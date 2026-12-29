#pragma once
#include "ThreadFit.h"
/* Pass the exports of one ThreadFit module. Jobs and all inputs remain owned
   by the caller, immutable until fit_team_step returns. Each actor and draw
   handle must be distinct. No overlapping calls, including close. */
#ifdef __cplusplus
extern "C" {
#endif
typedef struct FitTeam FitTeam;
typedef struct FitOps {
    int (*root)(Fit*,float,float,float);
    int (*advance)(Fit*,const float*,const FitCapsule*,int,const FitWind*,int);
    int (*render)(FitDraw*,Fit*);
} FitOps;
typedef struct FitJob {
    Fit* actor;
    FitDraw* draw; /* Null only for objects that do not require CPU draw buffers. */
    const FitCapsule* capsules;
    const FitWind* winds;
    float params[10], root[3];
    int nc, nw;
    float weight; /* initial cost estimate; optional */
    int result;
} FitJob;
#if defined(_WIN32) && defined(FIT_TEAM_BUILD)
#define FIT_TEAM_API __declspec(dllexport)
#else
#define FIT_TEAM_API
#endif
FIT_TEAM_API FitTeam* fit_team_open(int lanes, int capacity, const FitOps* ops);
FIT_TEAM_API void fit_team_close(FitTeam*);
FIT_TEAM_API int fit_team_step(FitTeam*, FitJob*, int n);
/* Submit current-frame buffers on the caller in requested front-to-back
   order while workers keep solving other actors. Do not reenter this team
   or access any actor except the published one. A callback failure stops
   submission but all worker jobs finish before the call returns. */
typedef int (*FitPublish)(void* context,int index);
FIT_TEAM_API int fit_team_stream(FitTeam*,FitJob*,int n,const int* order,int visible,FitPublish,void* context);
/* Optional for opaque rendering only. Submission in completion order.
 * Use the ordered version for transparency, blending or stable tie breaks. */
FIT_TEAM_API int fit_team_ready(FitTeam*,FitJob*,int n,const int* order,int visible,FitPublish,void* context);
FIT_TEAM_API int fit_team_sizeof_job(void);
#ifdef __cplusplus
}
#endif
