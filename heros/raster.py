"""A small z-buffer renderer: pictures to look at, and what each camera sees."""
import numpy as np, numba as nb
@nb.njit(cache=True)
def _fill(P, F, W, H, Z, ID, B):
    for t in range(F.shape[0]):
        a, b, c = P[F[t,0]], P[F[t,1]], P[F[t,2]]
        x0=max(0,int(np.floor(min(a[0],b[0],c[0])))); x1=min(W-1,int(np.ceil(max(a[0],b[0],c[0]))))
        y0=max(0,int(np.floor(min(a[1],b[1],c[1])))); y1=min(H-1,int(np.ceil(max(a[1],b[1],c[1]))))
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-12: continue
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px=x+0.5; py=y+0.5
                u=((px-a[0])*(c[1]-a[1])-(c[0]-a[0])*(py-a[1]))/d; v=((b[0]-a[0])*(py-a[1])-(px-a[0])*(b[1]-a[1]))/d; w=1-u-v
                if u<-1e-6 or v<-1e-6 or w<-1e-6: continue
                z=w*a[2]+u*b[2]+v*c[2]
                if z>Z[y,x]: Z[y,x]=z; ID[y,x]=t; B[y,x,0]=w; B[y,x,1]=u; B[y,x,2]=v
def fill(P,F,W,H):
    """P: x right, y down in pixels, z toward the viewer."""
    Z=np.full((H,W),-1e9); ID=np.full((H,W),-1,np.int64); B=np.zeros((H,W,3)); _fill(P.astype(np.float64),F.astype(np.int64),W,H,Z,ID,B); return Z,ID,B
def normals(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); N=np.zeros_like(V)
    for k in range(3): np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def view(V,F,turn=0,scale=800,cx=512,cy=1500,W=1024,H=1536,color=None,tex=None,uv=None,Fuv=None,N=None,bg=(205,208,218),mid=(0,0,0),flat=False,up=0):
    """turn in degrees round Y: 0 front, 90 from his left. (V in metres, Y up, facing +Z)"""
    a=np.radians(turn); r=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]); e=np.radians(up); r=np.array([[1,0,0],[0,np.cos(e),-np.sin(e)],[0,np.sin(e),np.cos(e)]])@r
    Q=(V-np.array(mid))@r.T; P=np.stack([cx+Q[:,0]*scale,cy-Q[:,1]*scale,Q[:,2]*scale],1); Z,ID,B=fill(P,F,W,H); m=ID>=0; im=np.full((H,W,3),bg,np.float64)
    if N is None: N=normals(V,F)
    n=(N[F[ID[m]]]*B[m][:,:,None]).sum(1)@r.T; n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); L=np.array([-0.35,0.5,0.8]); L/=np.linalg.norm(L); s=0.35+0.65*np.clip(n@L,0,1)
    if tex is not None:
        q=(uv[(Fuv if Fuv is not None else F)[ID[m]]]*B[m][:,:,None]).sum(1); h,w=tex.shape[:2]; c=tex[np.clip((q[:,1]*h).astype(int),0,h-1),np.clip((q[:,0]*w).astype(int),0,w-1)].astype(float)[:,:3]; s=0.75+0.25*s
    elif color is not None: c=(color[F[ID[m]]]*B[m][:,:,None]).sum(1)
    else: c=np.full((m.sum(),3),200.0)
    im[m]=c if flat else c*s[:,None]
    return np.clip(im,0,255).astype(np.uint8)
