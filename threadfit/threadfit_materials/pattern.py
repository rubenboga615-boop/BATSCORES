"""Authoring-only unilateral contact between two ordered DRF3 layers.
Each call handles one unambiguous, oriented patch. No per-frame dependency.
"""
import numpy as np
from .codec import table

def _points(a,n,d,label):
    p=np.asarray(a,dtype=np.float64)
    if n<=0 or p.shape!=(n,d) or not np.isfinite(p).all():
        raise ValueError(f'Expected {n} finite {d}D {label}')
    return p

def _pick(mask,n):
    if mask is None:return np.arange(n)
    active=np.asarray(mask)
    if active.shape!=(n,) or active.dtype.kind!='b' or not active.any():
        raise ValueError('expected a nonempty boolean selection')
    return np.flatnonzero(active)

def _main(part):
    n=len(part['skin']) if 'skin' in part else len(part['rest'])
    return _points(part['bind'][:n],n,3,'primary positions')

def _cross(a,b):return a[...,0]*b[...,1]-a[...,1]*b[...,0]

def _bad(ids,mask,what):
    if np.any(mask):
        bad=ids[mask]
        raise ValueError(f'{what}: {len(bad)} at {bad[:8].tolist()}')

class _Chart:
    """Use a 2D grid to test only nearby parent faces. Preserve seam identity."""
    eps=2.e-6
    def __init__(self,uv,triangles):
        f=np.asarray(triangles)
        if (f.ndim!=2 or f.shape[1]!=3 or not f.size or f.dtype.kind not in 'iu'
                or f.min()<0 or f.max()>=len(uv)):
            raise ValueError('triangles must index the primary surface')
        # Stable witness across face order and winding changes.
        self.t=np.unique(np.sort(f.astype(np.int64),axis=1),axis=0)
        z=uv[self.t]
        self.low=z.min((0,1))
        self.span=z.max((0,1))-self.low
        if self.span.min()<1.e-12:raise ValueError('degenerate inner chart extent')
        z=(z-self.low)/self.span
        a,b,c=z.transpose(1,0,2)
        self.a,self.b,self.c=a,b-a,c-a
        self.area=_cross(self.b,self.c)
        _bad(np.arange(len(self.t)),abs(self.area)<1.e-14,'degenerate chart triangles')
        self.size=max(1,min(256,int(np.sqrt(len(f)/6))))
        lo=self.key(z.min(1)-self.eps*3)
        hi=self.key(z.max(1)+self.eps*3)
        size=hi-lo+1
        counts=size[:,0]*size[:,1]
        if counts.sum()>max(4_000_000,64*len(f)):
            raise ValueError('extreme chart overlap. Split the patch')
        ids=np.repeat(np.arange(len(self.t)),counts)
        k=np.arange(len(ids))-np.repeat(np.cumsum(counts)-counts,counts)
        cells=(lo[ids,0]+k%size[ids,0])+(lo[ids,1]+k//size[ids,0])*self.size
        self.indices=ids[np.argsort(cells,kind='stable')]
        self.starts=np.r_[0,np.bincount(cells,minlength=self.size**2).cumsum()]
    def key(self,x):
        return np.floor(np.clip(x,0,1)*self.size).astype(np.int64).clip(0,self.size-1)

    def resolve(self,uv,ids,name):
        q=(uv[ids]-self.low)/self.span
        chunks=[]
        for start in range(0,len(q),2048):
            p=q[start:start+2048]
            subset=ids[start:start+len(p)]
            x,y=self.key(p).T
            key=x+y*self.size
            first=self.starts[key];counts=self.starts[key+1]-first
            if counts.sum()>2_000_000:raise ValueError('chart too dense. Split the patch')
            rows=np.repeat(np.arange(len(p)),counts)
            stride=np.arange(len(rows))-np.repeat(np.cumsum(counts)-counts,counts)
            faces=self.indices[np.repeat(first,counts)+stride]
            delta=p[rows]-self.a[faces]
            b=_cross(delta,self.c[faces])/self.area[faces]
            c=_cross(self.b[faces],delta)/self.area[faces]
            w=np.column_stack((1.-b-c,b,c))
            ok=w.min(1)>=-self.eps
            rows=rows[ok];w=w[ok];faces=faces[ok]
            _bad(subset,np.bincount(rows,minlength=len(p))==0,'uncovered '+name)
            # At a shared edge or corner, all positive-weight vertex IDs must agree.
            same=np.sort(np.where(w>self.eps*2,self.t[faces],-1),axis=1)
            ambiguous=(rows[1:]==rows[:-1])&np.any(same[1:]!=same[:-1],axis=1)
            if ambiguous.any():
                conflict=np.unique(rows[1:][ambiguous])
                raise ValueError(f'ambiguous {name}, split or unwrap at {subset[conflict[:8]].tolist()}')
            keep=np.r_[True,rows[1:]!=rows[:-1]]
            w=w[keep].clip(0.,1.)
            chunks.append((self.t[faces[keep]],w/w.sum(1,keepdims=True)))
        return tuple(np.concatenate(col)for col in zip(*chunks))

def link_pattern(parts,parent,child,triangles,*,inner_uv,control_uv,display_uv,
                 normal,display_normal=None,clearance_m=.004,reach_m=.060,
                 max_anchor_m=.060,control_mask=None,display_mask=None):
    """Return a new child dict and link statistics without modifying the input.
    Inputs are material coordinates from ONE aligned chart, not packed texture UVs.
    Parent faces and display coordinates index primary vertices only. Explicit masks
    select one patch; their complements are untouched. Normals point outwards.
    DRF3 stores one supporting vertex. Interpolation establishes the initial gap;
    the nearest face vertex supplies motion. Reject excessive anchor distance.
    """
    if not all(isinstance(j,(int,np.integer)) for j in (parent,child)) or not (0<=parent<child<len(parts)):
        raise ValueError('place the supporting layer before the outer one')
    if not np.isfinite([clearance_m,reach_m,max_anchor_m]).all() or not (
        0<=clearance_m<reach_m<=.30 and max_anchor_m>0):
        raise ValueError('invalid clearance, reach or anchor tolerance')
    a,b=parts[parent],parts[child]
    if b.get('parent',-1) not in (-1,parent):raise ValueError('different parent assigned')
    inside=_main(a);display=_main(b)
    n=len(b['rest']);m=len(display)
    control=_points(b['rest'],n,3,'control positions')
    ic=_pick(control_mask,n);iv=_pick(display_mask,m)
    uv=_points(inner_uv,len(inside),2,'inner coordinates')
    chart=_Chart(uv,triangles)
    planes=np.array(b['planes'],dtype='<f4',copy=True)
    supports=np.array(b.get('supports',table(np.full(n,-1,'i'),np.zeros(n))),dtype='<f4',copy=True)
    walls=np.ascontiguousarray(b.get('walls',np.empty((0,6))),dtype='<f4')
    if planes.shape!=(n,4)or supports.shape!=(n,2)or walls.ndim!=2 or walls.shape[1]!=6:
        raise ValueError('unexpected DRF3 array shape')
    _bad(ic,(supports.view('<i4')[ic,0]!=-1)|(np.linalg.norm(planes[ic,:3],axis=1)>1.e-7),
         'control stop already assigned')
    old=walls.view('<i4')[:,:2]
    _bad(iv,np.isin(iv,old[old[:,1]>=0,0]),'display support already assigned')

    def resolve(x,ids,q,outward,name):
        uv=_points(q,len(x),2,name+' coordinates')
        norm=np.asarray(outward,dtype=np.float64)
        if norm.shape==(3,):norm=np.broadcast_to(norm,(len(x),3))
        norm=_points(norm,len(x),3,name+' normals')[ids]
        r=np.linalg.norm(norm,axis=1)
        _bad(ids,(r<1.e-8)|~np.isfinite(r),'invalid normal '+name)
        norm/=r[:,None]
        faces,w=chart.resolve(uv,ids,name)
        contact=(inside[faces]*w[:,:,None]).sum(1)
        v=x[ids]-contact
        g=(v*norm).sum(1)-clearance_m
        _bad(ids,g< -1.e-6,name+' inside clearance, check layer order')
        _bad(ids,np.linalg.norm(v,axis=1)>reach_m,name+' beyond reach')
        # Compatible with the one-index DRF3 format. Canonical corner ties.
        offset=np.linalg.norm(inside[faces]-contact[:,None,:],axis=2)
        j=faces[np.arange(len(ids)),np.argmin(offset,axis=1)]
        dist=np.linalg.norm(inside[j]-contact,axis=1)
        _bad(ids,dist>max_anchor_m,name+' anchor too far, split or refine')
        return j,np.column_stack((norm,g.clip(0))),float(dist.max())

    c,p,d1=resolve(control,ic,control_uv,normal,'control')
    i,q,d2=resolve(display,iv,display_uv,normal if display_normal is None else display_normal,'display')
    supports[ic]=table(c,np.ones(len(ic)))
    planes[ic]=p
    extra=table(iv,i,q)
    if len(walls)+len(extra)>8*m:raise ValueError('too many display contacts')
    part=dict(b,parent=int(parent),supports=supports,planes=planes,walls=np.vstack((walls,extra)))
    report=dict(controls=len(ic),display=len(iv),max_anchor_m=max(d1,d2),
                min_gap_m=float(min(p[:,3].min(),q[:,3].min())),
                max_gap_m=float(max(p[:,3].max(),q[:,3].max())))
    return part,report
