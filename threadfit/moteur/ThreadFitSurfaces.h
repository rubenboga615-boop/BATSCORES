#ifndef THREADFIT_SURFACE_PAIRS_H
#define THREADFIT_SURFACE_PAIRS_H
/* Optional final contact pass for two ordered sheets. Same metre coordinate
 * system for both meshes, arbitrary world axes. Cdecl. One owner per pair.
 * Pass triangle index COUNTS (multiples of 3). Connectivity is copied.
 * Each call refits the inner surface to the current pose, reads the proposed
 * outer positions, and writes the corrected surface. No geometry is hidden.
 * Apply from inner to outer after fitting. Pass only the intended panels.
 * A head, arm or prop on the opposite side cannot define the layer order.
 */
#ifdef _WIN32
#ifdef THREADFIT_PAIR_BUILD
#define FIT_PAIR __declspec(dllexport)
#else
#define FIT_PAIR
#endif
#else
#define FIT_PAIR __attribute__((visibility("default")))
#endif
#ifdef __cplusplus
extern "C" {
#endif
typedef struct FitSurfacePair FitSurfacePair;
typedef struct FitSurfaceStats {
    int candidates,point,edge,blocked,degenerate,moved,limited,passes;
    float maxPush,maxDemand;
} FitSurfaceStats;
FIT_PAIR FitSurfacePair* fit_surface_open(int inner,const int*innerTri,int innerIndices,
                                          int outer,const int*outerTri,int outerIndices);
FIT_PAIR void fit_surface_close(FitSurfacePair*);
/* escapeXYZ: one nonzero world-space outward direction per outer vertex.
 * movable: optional 0..1 multiplier on the travel budget search+gap, 0
 * locks the point. weld: optional representative map. For split UV vertices
 * set weld[i]=j and weld[j]=j, using identical directions and mobility.
 * slope limits the fall-off of a correction along neighbouring edges.
 * gap measures a separation along the chosen direction, not Euclidean
 * thickness. search limits inward recovery. 1..8 passes, 0..32 smoothing
 * sweeps. Stats describe the solve, not a subsequent validation test.
 * result may alias outerXYZ. -1 null/shape, -2 range, -3 vertex/map,
 * -4 allocation/exception. Only consume result on success.
 */
FIT_PAIR int fit_surface_project(FitSurfacePair*,const float* innerXYZ,int inner,
    const float*outerXYZ,int outer,const float*escapeXYZ,const float*movable,
    const int*weld,float gap,float search,float slope,int passes,int smooth,
    float*result,FitSurfaceStats*stats);
/* Multiple independent sources, in authored inside-to-outside order.
 * The frame tag is a monotone host tick. Supply each panel once per tick
 * after pose + cloth + trim, in any order. Results are copies. The host
 * must still check intersections outside the authored search bands.
 * This stage does NOT feed displacement into the physical integrator.
 * Return -5 for duplicate/out-of-order/incomplete operations.
 */
typedef struct FitLayers FitLayers;
typedef struct FitLayersStats {
    int moved,degenerate,pairs,unresolved;
    float maxPush,remaining;
} FitLayersStats;
typedef struct FitContactStats {
    int inner,outer,before,after,blocked,limited,edge,passes;
    float demand,remaining;
} FitContactStats;
FIT_PAIR FitLayers* fit_layers_open(int count);
FIT_PAIR void fit_layers_close(FitLayers*);
FIT_PAIR int fit_layers_panel(FitLayers*,int id,int n,const int*indices,int count,
    float maxPush,const float*mobility,const int*weld);
FIT_PAIR int fit_layers_contact(FitLayers*,int inner,int outer,float gap,float search);
FIT_PAIR int fit_layers_reset(FitLayers*);
FIT_PAIR int fit_layers_begin(FitLayers*,int frame,int passes,int smooth,float slope);
FIT_PAIR int fit_layers_put(FitLayers*,int id,int frame,const float*xyz,int n,const float*escape);
/* Query before running an outer solver. All lower IDs must have been put.
 * Previous offset is optional, in metres. Return n planes (nx,ny,nz,gap)
 * relative to current control guide xyz. Supply them to a regular fit_pose.
 * A guide and a display are different domains and may have different sizes. */
FIT_PAIR int fit_layers_planes(FitLayers*,int id,int tick,const float*guide,int n,
    const float*escape,const float*offset,float reach,float padding,float*planes);
FIT_PAIR int fit_layers_solve(FitLayers*,FitLayersStats*);
FIT_PAIR int fit_layers_read(const FitLayers*,int id,float*xyz,int n);
FIT_PAIR int fit_layers_report(const FitLayers*,FitContactStats*,int capacity);
#ifdef __cplusplus
}
#endif
#endif
