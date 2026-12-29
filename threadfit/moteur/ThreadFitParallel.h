#ifndef THREADFIT_PARALLEL_H
#define THREADFIT_PARALLEL_H
#include "ThreadFit.h"
/* Optional high-detail, guided secondary solve. One pool belongs to the
 * application's scheduler. Total includes the calling lane. The last lane
 * always runs on the caller. Core masks are optional Windows x64 hints,
 * one uint64_t per helper, in the current processor group. NULL leaves all
 * scheduling to the OS. No change to caller affinity or process priorities.
 * FitTeam (Crowd.h) separately distributes independent characters.
 */
#ifdef __cplusplus
extern "C" {
#endif
typedef struct FitPool FitPool;
typedef struct FitLaneRange {
    int start,total,control,columns;
} FitLaneRange;
FitPool* fit_pool_open(int slots,const uint64_t*workerMasks);
void fit_pool_close(FitPool*);
int fit_pool_mask_failures(const FitPool*);
/* Exactly one range per layer. Ranges must partition [0,slots). Specify
 * control=1 for original control order, or 2..5 for island scheduling,
 * leaving at least one helper for proximity preparation. columns=1
 * partitions a single regular control sheet along material columns.
 * Link once before stepping. A linked character keeps its pool alive.
 */
int fit_pool_link(Fit*,FitPool*,const FitLaneRange*spec,int n);
/* 1 ran in parallel. Other results use the normal serial path instead.
 * 0 inactive, -1 incompatible step, -2 busy, -3 initialisation error,
 * -4 invalid character. Read on the character's owner thread. */
int fit_pool_status(const Fit*);
#ifdef __cplusplus
}
#endif
#endif
