#ifndef THREADFIT_H
#define THREADFIT_H
/* Plain C entry points. metres, seconds, kilograms, Z up. Cdecl on Windows.
 * One owner thread per handle. Profile and render assets are copied on open.
 * All returned pointers belong to the handle. Copy before mutating or freeing.
 * Surface buffers have exactly the number of vertices returned by fit_count.
 */
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Garment Fit;
typedef struct Draw FitDraw;
typedef struct FitPoint { float x,y,z; } FitPoint;
typedef struct FitPlane { FitPoint normal;float gap; } FitPlane;
typedef struct FitCapsule { FitPoint a;float ra;FitPoint b;float rb; } FitCapsule;
/* Relative to the garment root. Local multiplier is smoothstep(0,1,
 * dot(gradient,x)+bias). Gradient 0 and bias 1 cover the whole garment. */
typedef struct FitWind {FitPoint velocity, gradient; float bias;} FitWind;
enum FitParam {
    FIT_WIND_X=0,FIT_WIND_Y,FIT_WIND_Z,FIT_FORCE_AX,FIT_FORCE_AY,FIT_FORCE_AZ,
    FIT_INLET,FIT_LEAKAGE,FIT_DRAG,FIT_CONTACTS
};
enum FitMeasure {
    FIT_PRESSURE_POS_X=0,FIT_PRESSURE_NEG_X,FIT_PRESSURE_PEAK,FIT_VOLUME_RATE,
    FIT_CAPSULE_EVENTS,FIT_APERTURE,FIT_WALL_EVENTS,FIT_WALL_STEP,
    FIT_DENSE_CAPSULE_EVENTS,FIT_LAYER_EVENTS,FIT_LAYER_STEP,FIT_MAX_SPEED,
    FIT_SELF_EVENTS,FIT_SELF_DEPTH,FIT_SELF_OVERFLOW,
    FIT_REACH_CONFLICTS,FIT_REACH_MAX_EDGE,FIT_REACH_SLIDES,FIT_REACH_DENSE,
    FIT_CONTACT_PAIRS,FIT_CONTACT_SUBSTEPS
};
Fit *fit_open(const void *bytes,int size,int substeps,int override_passes,int steps_per_second);
int fit_parts(Fit*);
/* Optional exact local sleep. 0 disables it (default). 2..36000 stable
 * physics ticks enable it. Reconfiguration wakes every part. */
int fit_local_sleep(Fit*,int quiet_steps);
/* 1 if this layer skipped a solve on the last step, 0 if awake, -1 if invalid. */
int fit_sleeping(Fit*,int layer);
int fit_nodes(Fit*,int layer);
/* Copy once per asset. Each array must hold n=fit_nodes entries. The control
 * guide is rest[k] + (skin[driver[k]] - bindAtDriver[k]). */
int fit_control_map(Fit*,int layer,int n,int *driver,FitPoint *rest,FitPoint *bindAtDriver);
/* Optional moving capsule repair. 0 disables it (the default), otherwise
 * use 1..48 constraint passes, extension ratio [1,2], slip gain [0,6].
 * A value such as (16,1.03,3) suits hanging free edges, not a fitted lining.
 * A linked layer can increase the whole garment's substep count during fast
 * contact. Conflicting pin/clearance constraints still require authoring. */
int fit_capsule_limits(Fit*,int layer,int passes,float ratio,float slip);
int fit_count(Fit*,int layer);
void fit_close(Fit*);
void fit_reset(Fit*);
/* Local root translation velocity for in-place deformation data. Reset clears velocity.
 * Do not subtract actor speed externally too. World->local rotation must be orthonormal.
 * The optional cut lock keeps the metric of the supplied neutral cloth across fit_pose.
 * Configure per layer on creation/reset. The setting survives reset. */
int fit_set_root_velocity(Fit*,float x,float y,float z);
/* Both channels default to 1. Velocities are in CURRENT local coordinates.
 * Supply in-place poses. The velocity of the selected pivot is passed via
 * fit_set_root_velocity. Spin in rad/s = log(Rprev^T Rnow) / dt. Holds
 * until changed: submit zero at the end of a turn. Right-handed axes.
 * On teleport call fit_discontinuity before submitting new motion. A full
 * fit_reset clears velocity, pivot, spin and history but keeps gains. */
/* Optional reference overlay. Enable before first pose or step. Expects
 * locally solved poses via fit_pose with planes=null. Local pose acceleration
 * is not repeated. Both root air channels are ON here too. Only disable
 * an air channel when already included in the cache.
 * Additional dynamic colliders must be in neutral solve space, not posed
 * space. Use the ordinary path for a live body requiring pose contacts. */
int fit_reference_mode(Fit*,int on);
/* Optional anonymous per-pose contact radius in metres, one per primary
 * cloth vertex. Get size and measure only after fitting the CURRENT pose.
 * On replay call fit_pose then fit_reference_budget. Reset and fit_pose
 * invalidate the old radii. A live body, if present, takes precedence.
 * Clear by passing count 0. Extra seam vertices inherit primary offsets. */
/* For closed pleated bands centred on local Z. Optional after fit_pose.
 * Concatenate 1 to 4 supports. Each layout pair is [total points, lower points].
 * The lower group is a prefix (e.g. a boot). The rest is a local extension.
 * blend in 0..1, height above lower group in m, additional padding [0,.1).
 * Re-measure or supply any motion budget AFTER this correction. */
int fit_reference_transition(Fit*,int layer,const FitPoint*points,const int*layout,int count,float blend,float height,float padding);
int fit_reference_size(Fit*,int layer);
int fit_reference_measure(Fit*,int layer,float*out,int count);
int fit_reference_budget(Fit*,int layer,const float*in,int count);
/* Motion air mask (default 3, survives reset). Bit 0 subtracts pivot velocity,
 * bit 1 subtracts spin x (sample - pivot). No effect on inertial forces.
 * Wind input remains the ambient medium velocity in the actor basis. */
int fit_motion_air(Fit*,int mask);
/* Optional contact budget relative to a non-intersecting guide.
 * Local body and footwear samples in metres every tick. Zero clears. */
int fit_reference_topology(Fit*,FitDraw*);
int fit_reference_body(Fit*,const FitPoint* cloud,int count);
/* Additional guard for an enclosed body (Z up). Update the local cloud
 * each tick before fit_step. Pass count=0 to clear. No pointer retained. */
int fit_reference_guard(Fit*,int layer,const FitPoint* cloud,int count);
int fit_set_frame_spin(Fit*,float wx,float wy,float wz,float px,float py,float pz);
int fit_inertia(Fit*,float translation,float rotation);
void fit_discontinuity(Fit*);
int fit_lock_cut(Fit*,int layer,int enabled);
/* 0 = use the DRF3 pass count. 2..96 adaptive sweeps. -2 if no surface links. */
int fit_surface_passes(Fit*,int layer,int passes);
/* Optional normalized movement weights for adaptive passes on regular
 * surfaces. Count = primary display vertices (excluding seam copies).
 * Use zero passes, null, 0 to return to the profile's original guard. */
int fit_surface_policy(Fit*,int layer,int passes,const float *movable,int count);
/* Optional skinned rest input and per-control contact planes. One call per
 * moving layer before stepping. The topology must match the authoring mesh. */
int fit_pose(Fit*,int layer,const FitPoint *posed,int count,const FitPlane *optional_planes);
/* Standard settings {vx,vy,vz, ax,ay,az, 1,1,1,1}. Up to 64 capsules.
 * Keep the order of moving capsules stable. A sphere uses two equal endpoints.
 * Success returns 0. One step advances 1/steps_per_second simulation seconds. */
int fit_step(Fit*,const float input[10],const FitCapsule *shapes,int count);
/* Added for the workshop: the most substeps fast capsules may ask for (default 16). */
int fit_max_substeps(Fit*,int n);
/* Aerodynamic interpolation between signed normal quadratic and the
 * full-speed times normal-speed term. Zero (default) retains legacy drag.
 * Optional source sampler. Pass the same output to all actors in one field.
 * Seconds in [0,86400], relative intensity [0,.4]. Zero intensity = identity. */
int fit_set_incidence(Fit*,float mix);
int fit_sample_wind(const FitWind* mean,int count,float seconds,float intensity,uint32_t seed,FitWind* out);
/* Up to four 0..18 m/s instantaneous source slots. If supplied, these replace input[0..2].
 * Disable a slot with zero velocity. Other inputs are identical to fit_step. */
int fit_step_winds(Fit*,const float input[10],const FitCapsule*,int count,const FitWind*,int n);
const FitPoint *fit_xyz(Fit*,int layer);
const FitPoint *fit_motion(Fit*,int layer);
const float *fit_stats(Fit*,int layer);
int fit_control_xyz(Fit*,int layer,FitPoint *out,int count);
/* Optional rendering adapter, UV copies and area-weighted normals.
 * unity_y_up=1 swaps Y and Z. Buffers remain owned by FitDraw.
 */
FitDraw *fit_draw_open(Fit*,const char *mesh,int bytes,int unity_y_up);
void fit_draw_close(FitDraw*);
int fit_draw_count(FitDraw*);
/* Default all enabled. Omit only externally invisible cloth layers. Physics
 * still advances on all layers. Call update again before displaying a layer.
 * Treat all fit_draw_read memory (including shared triangles) as read-only. */
int fit_draw_layers(FitDraw*,uint32_t mask);
int fit_draw_update(FitDraw*,Fit*);
/* 0 is original precision. Ramp continuously to 1 (middle) or 2 (far).
 * Install immutable compact-to-source maps before requesting reduced display
 * buffers. Input positions index the source before UV duplication. Indices
 * are relative to that compact list. Mask bits 1,2,4 select full,mid,far.
 * Returned buffers stay allocated until close. Read only active outputs. */
int fit_detail(Fit*,float level);
/* Optional. Call prepare once per immutable mesh, then select each step.
 * 0 = all source vertices, 1 = mid + far, 2 = far only. When active
 * read the compact outputs only. Dense xyz/motion are not complete.
 * Disable before changing mesh, reading dense buffers or a new sweep. */
int fit_lod_prepare(Fit*,FitDraw*);
int fit_compact(Fit*,int mode);
int fit_lod_mesh(FitDraw*,int patch,int level,const int* map,int n,const int* tri,int nindices);
const FitPoint* fit_lod_read(FitDraw*,int patch,int level,int normal);
int fit_draw_outputs(FitDraw*,int mask);
enum FitView {
    FIT_GROUP=0,FIT_PART,FIT_DRAW_VERTS,FIT_INDEX_COUNT,
    FIT_TRIANGLES,FIT_RGBA,FIT_UV,FIT_DRAW_XYZ,FIT_NORMALS,
    FIT_SOURCE_VERTS,FIT_UV_DUPLICATES
};
intptr_t fit_draw_read(FitDraw*,int patch,int query);
void *fit_alloc(int);
void fit_free(void*);
#ifdef __cplusplus
}
#endif
#endif
