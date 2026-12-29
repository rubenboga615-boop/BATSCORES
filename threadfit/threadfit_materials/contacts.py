"""Optional unilateral stops for a narrow free layer over a bounded lining.

For a cut where the two pieces already overlap and the inner piece has a
known displacement allowance, author a smooth, one-sided rest envelope.
This is a local approximation, not a replacement for moving body collision.
Positions and all tolerances in m, outward in the same frame as part['bind'].
"""
import numpy as np
from .codec import table

def underlay_stops(part, outer_ids, inner_ids, outward, *, reserve=.012, spread=.035,
                    fade=.055, max_travel=.075):
    """Return supplemental DRF3 walls. Only approach along 'outward' is limited.

    reserve is the normal allowance for the underlay including cloth thickness.
    spread controls the smooth envelope in the two tangential directions.
    fade is the tangential radius outside which a stop is disabled. Bindings,
    pose, wind weights and the movement of the underlay are never modified.
    Apply only where a rest-frame plane remains meaningful over the motion.
    """
    n=np.asarray(outward,dtype='f').reshape(3)
    if not np.isfinite([*n,reserve,spread,fade,max_travel]).all() or not np.linalg.norm(n)>1.e-6 or min(spread,fade,max_travel)<=0 or reserve<0:
        raise ValueError('Invalid underlay envelope')
    n=n/np.linalg.norm(n)
    x=part['bind'][:len(part['skin'])] if 'skin' in part else part['bind']
    ids=np.asarray(outer_ids,dtype='i').ravel()
    j=np.asarray(inner_ids,dtype='i').ravel()
    if not len(j)or not len(ids) or min(ids.min(),j.min())<0 or max(ids.max(),j.max())>=len(x) or len(np.intersect1d(ids,j)):
        raise ValueError('Expected two disjoint sets within the main surface')
    a=np.eye(3,dtype='f')[np.argmin(abs(n))]
    t=np.cross(n,a);t/=np.linalg.norm(t)
    basis=np.column_stack((n,t,np.cross(n,t)))
    uv=x@basis
    bottom=uv[j]
    chunks=[]
    for start in range(0,len(ids),128):
        ix=ids[start:start+128]
        q=uv[ix]
        delta=q[:,None,:]-bottom[None,:,:]
        dist2=delta[:,:,1]**2+delta[:,:,2]**2
        # Smooth one-sided envelope. Rest is always feasible.
        gap=np.maximum(0.,np.min(delta[:,:,0]+dist2/(2*spread),axis=1)-reserve)
        fadeout=np.clip((np.sqrt(dist2.min(axis=1))/fade-.58)/.42,0.,1.)
        gap=gap+fadeout**2*(3.-2.*fadeout)*max_travel
        take=gap<max_travel
        count=take.sum()
        if count:chunks.append(table(ix[take],np.full(count,-1,'i'),np.tile(n,(count,1)),gap[take].astype('f')))
    return np.vstack(chunks) if chunks else np.empty((0,6),'f')