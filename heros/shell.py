"""The mass of the hair: the scalp blown up to the outline of the pictures. The locks of the pictures are laid on it later."""
import numpy as np, trimesh
from scipy.spatial import cKDTree
from raster import normals, view
from hair import V,T,N,side,K,EY
from scipy.interpolate import RBFInterpolator
def shell():
    c=V[T].mean(1); s=side(c); X,Y=s[:,0],s[:,1]
    m=(c[:,1]>1.60)&(Y<680)&(np.abs(c[:,0])<0.0800)&~((np.abs(c[:,0])>0.066)&(X>545)&(X<705)&(Y>352))
    m&=(Y<345)|((X>505)&(Y<500))|(X>640); m&=~((X<480)&(Y>300)); m&=~((X>505)&(X<640)&(Y>380)&(np.abs(c[:,0])<0.05))
    t=T[m]; g=trimesh.Trimesh(V,t,process=False); g.update_faces(np.ones(len(t),bool)); g.remove_unreferenced_vertices(); g=max(g.split(only_watertight=False),key=lambda q:len(q.faces)); 
    for _ in range(2): g=g.subdivide_loop(1)
    p=np.array(g.vertices); f=np.array(g.faces); n=normals(p,f); s=side(p); Y=s[:,1]; X=s[:,0]
    h=np.interp(Y,[40,120,200,280,340,400,470,560,660],[27,30,28,24,18,11,9,8,4])
    h+=np.clip((440-X)/110,0,1)*np.clip((300-Y)/70,0,1)*4
    h*=np.where((X<645)&(Y>300),np.interp(Y,[300,350,400],[1,0.40,0.16]),1)
    # thin at the free edge
    e=g.edges_sorted; u,k=np.unique(e,axis=0,return_counts=True); b=np.unique(u[k==1]); d=cKDTree(p[b]).query(p)[0]; wall=np.where((X<470),0.016,0.022); h*=np.clip(d/wall,0.05,1)**0.55
    q=p+n*(h/1000)[:,None]
    import scipy.sparse as sp; A=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]]))).tocsr(); A.data[:]=1; D=np.asarray(A.sum(1)).ravel(); fix=np.isin(np.arange(len(p)),b)
    for _ in range(12): q=np.where(fix[:,None],q,q*0.4+0.6*(A@q)/D[:,None])
    return q,f
if __name__=='__main__':
    import cv2
    q,f=shell(); np.savez('shell.npz',v=q,f=f); print(len(f),q.min(0),q.max(0))
    d=np.load('body2.npz'); F=d['F'];G=d['G']; k=np.isin(G,['body','helper-l-eye','helper-r-eye']); a=F[k]; tb=np.r_[a[:,[0,1,2]],a[:,[0,2,3]]]; A=np.r_[V,q];B=np.r_[tb,f+len(V)]; C=np.r_[np.tile([235.,195,170],(len(V),1)),np.tile([120.,90,75],(len(q),1))]
    ims=[view(A,B,turn=t,color=C,W=1000,H=1000,cx=c,cy=399,scale=K,mid=(0,EY,0)) for t,c in ((0,632-140),(90,460),(180,500))]
    L=cv2.imread('ref/headLB.png')[:,:,::-1]; print(L.shape); r=[cv2.imread('ref/face.png')[:1000,140:1140,::-1],L[:,:660],L[:,660:]]
    def pad(i): o=np.full((1000,1000,3),255,np.uint8); h,w=min(1000,i.shape[0]),min(1000,i.shape[1]); o[:h,:w]=i[:h,:w]; return o
    out=[]
    for i in r+ims:
        i=pad(i).copy()
        for j in range(0,1000,100): cv2.line(i,(j,0),(j,999),(255,0,0) if j%500==0 else (90,200,255),1); cv2.line(i,(0,j),(999,j),(255,0,0) if j%500==0 else (90,200,255),1)
        out.append(cv2.resize(i,(700,700),interpolation=cv2.INTER_AREA))
    cv2.imwrite('o.png',np.vstack([np.hstack(out[:3]),np.hstack(out[3:])])[:,:,::-1])
