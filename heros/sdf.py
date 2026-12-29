"""Solids as distance fields on a grid. Metres."""
import numpy as np, numba as nb
from scipy import ndimage as ni
from skimage.measure import marching_cubes
class Grid:
    def __init__(s,lo,hi,h): s.lo=np.array(lo,float); s.h=h; s.n=np.ceil((np.array(hi)-s.lo)/h).astype(int)+1; s.X,s.Y,s.Z=[(s.lo[i]+np.arange(s.n[i])*h).astype(np.float32).reshape([-1 if j==i else 1 for j in range(3)]) for i in range(3)]
    def mesh(s,d,level=0.0,blur=0.0):
        d=np.broadcast_to(d,s.n).astype(np.float32); d=ni.gaussian_filter(d,blur) if blur else d
        d=d.copy(); e=s.h
        for ax in range(3):
            for i in (0,-1): sl=[slice(None)]*3; sl[ax]=i; d[tuple(sl)]=np.maximum(d[tuple(sl)],e)
        v,f,_,_=marching_cubes(d,level,spacing=(s.h,)*3); return v+s.lo,f.copy()
def smax(a,b,k): h=np.clip(0.5-0.5*(b-a)/k,0,1); return b*(1-h)+a*h+k*h*(1-h)
def smin(a,b,k): return -smax(-a,-b,k)
def poly(px,py,pts):
    """distance to a closed polygon in the plane, negative inside"""
    pts=np.array(pts,float); x,y=np.broadcast_arrays(px,py); d=np.full(x.shape,1e9); s=np.ones(x.shape)
    for i in range(len(pts)):
        a,b=pts[i],pts[i-1]; ex,ey=b-a; wx,wy=x-a[0],y-a[1]; t=np.clip((wx*ex+wy*ey)/max(ex*ex+ey*ey,1e-12),0,1); d=np.minimum(d,(wx-ex*t)**2+(wy-ey*t)**2)
        c=np.stack([y>=a[1],y<b[1],ex*wy>ey*wx]); s=np.where(c.all(0)|(~c).all(0),-s,s)
    return (s*np.sqrt(d)).astype(np.float32)
@nb.njit(cache=True)
def _wind(V,T,lo,h,nx,ny,nz,C):
    for t in range(T.shape[0]):
        a,b,c=V[T[t,0]],V[T[t,1]],V[T[t,2]]; d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-16: continue
        i0=max(0,int(np.ceil((min(a[0],b[0],c[0])-lo[0])/h))); i1=min(nx-1,int(np.floor((max(a[0],b[0],c[0])-lo[0])/h))); j0=max(0,int(np.ceil((min(a[1],b[1],c[1])-lo[1])/h))); j1=min(ny-1,int(np.floor((max(a[1],b[1],c[1])-lo[1])/h)))
        for i in range(i0,i1+1):
            for j in range(j0,j1+1):
                x=lo[0]+i*h; y=lo[1]+j*h; u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/d; v=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/d
                if u<0 or v<0 or u+v>1: continue
                z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]); k=int(np.ceil((z-lo[2])/h)); k=min(max(k,0),nz-1); C[i,j,k]+= -1 if d>0 else 1
def solid(g,V,T,blur=0.0):
    """distance field of a closed mesh"""
    C=np.zeros(g.n,np.int32); _wind(V.astype(np.float64)+np.array([1.3e-7,2.1e-7,0]),T.astype(np.int64),g.lo,g.h,*g.n,C); inside=np.cumsum(C,2)>0; inside=ni.binary_opening(inside,iterations=1)|inside
    d=(ni.distance_transform_edt(~inside)-ni.distance_transform_edt(inside))*g.h; return ni.gaussian_filter(d.astype(np.float32),blur) if blur else d.astype(np.float32)
def capsule(g,a,b,ra,rb=None):
    a,b=np.array(a),np.array(b); rb=ra if rb is None else rb; e=b-a; t=np.clip(((g.X-a[0])*e[0]+(g.Y-a[1])*e[1]+(g.Z-a[2])*e[2])/(e@e),0,1); return np.sqrt((g.X-a[0]-e[0]*t)**2+(g.Y-a[1]-e[1]*t)**2+(g.Z-a[2]-e[2]*t)**2)-(ra+(rb-ra)*t)
def ellipsoid(g,c,r,R=np.eye(3)):
    q=[ (g.X-c[0])*R[0,i]+(g.Y-c[1])*R[1,i]+(g.Z-c[2])*R[2,i] for i in range(3)]; k=np.sqrt(sum((q[i]/r[i])**2 for i in range(3))); return (k-1)*min(r)
