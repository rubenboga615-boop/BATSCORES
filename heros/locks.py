"""After the hair is painted: the shell gets the relief of its picture, and loose locks break its outline."""
import numpy as np, cv2
from scipy.spatial import cKDTree
from raster import normals
from hair import flow,paint,K,EY
rng=np.random.default_rng(11)
D=dict(np.load('sheet_hair.npz')); v,f,uv=D['hair_v'],D['hair_f'],D['hair_uv']; T=cv2.imread('hair.png',-1); h=T.shape[0]; g=cv2.cvtColor(T[:,:,:3],cv2.COLOR_BGR2GRAY).astype(np.float32); g=cv2.GaussianBlur(g,(0,0),5)-cv2.GaussianBlur(g,(0,0),45)
_,idx,inv=np.unique(np.round(v*1e5).astype(int),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); s=cv2.remap(g,(uv[:,0]*h).astype(np.float32)[None],(uv[:,1]*h).astype(np.float32)[None],cv2.INTER_LINEAR)[0]; s=np.bincount(inv,s)/np.bincount(inv)
p=v[idx]; q=inv[f]; n=normals(p,q); Y=399-(p[:,1]-EY)*K
e=np.sort(np.r_[q[:,:2],q[:,1:],q[:,[2,0]]],1); u,c=np.unique(e,axis=0,return_counts=True); edge=np.unique(u[c==1]); far=np.clip(cKDTree(p[edge]).query(p)[0]/0.02,0,1)
bump=0.0022*np.sin(p@np.array([210,90,150.])+2*np.sin(p@np.array([60,170,-90.])))*np.clip((330-Y)/150,0.2,1); p=p+n*((np.clip(s,-22,26)*0.00016+bump)*far)[:,None]; n=normals(p,q); D['hair_v']=p[inv]; D['hair_n']=n[inv]
# loose locks
A=np.linalg.norm(np.cross(p[q[:,1]]-p[q[:,0]],p[q[:,2]]-p[q[:,0]]),axis=1); c=p[q].mean(1); X=632-c[:,2]*K; Yc=399-(c[:,1]-EY)*K; ok=~((X<330)&(Yc>130))&(X>95)&(Yc<600)&~((Yc>225)&(X<520))&~((X>470)&(X<690)&(Yc>265)); A=A*ok
N=130; i=rng.choice(len(q),N*8,p=A/A.sum()); P0=c[i]; N0=n[q[i]].mean(1); got=[0]; dist=np.linalg.norm(P0-P0[0],axis=1)
for _ in range(N-1): j=int(dist.argmax()); got.append(j); dist=np.minimum(dist,np.linalg.norm(P0-P0[j],axis=1))
tree=cKDTree(p); V=[];F=[];U=[];o=0; seg=13; m=4
for j in got:
    x=P0[j].copy(); y=399-(x[1]-EY)*K; L=np.interp(y,[60,200,400,600],[0.085,0.074,0.046,0.032])*rng.uniform(0.7,1.25); amp=rng.uniform(0.25,0.6); turn=rng.uniform(0.5,1.0)*rng.choice([-1,1]); ph=rng.uniform(-0.6,0.6); out=rng.uniform(0.003,0.009)*(1 if y<450 else 0.5); up=rng.uniform(-0.0014,-0.0004); C=[];M=[]
    for k in range(seg+1):
        t=k/seg; _,a=tree.query(x); nn=n[a]; on=x-nn*((x-p[a])@nn); C.append(on+nn*(-0.0012+(up+0.0012)*min(1,t*4)+out*max(0,t-0.45)**1.6*3)); M.append(nn); d=flow(on[None],nn[None])[0]; b=np.cross(nn,d); w=ph+amp*np.sin(turn*t*6)+turn*t*0.9; x=on+(d*np.cos(w)+b*np.sin(w))*L/seg
    C=np.array(C);M=np.array(M); C[1:-1]=(C[:-2]+2*C[1:-1]+C[2:])/4; d=np.gradient(C,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True); b=np.cross(M,d); b/=np.linalg.norm(b,axis=1,keepdims=True)+1e-9; M=np.cross(d,b); t=np.linspace(0,1,seg+1); w=rng.uniform(0.0014,0.0028)*np.minimum(1,0.3+t*3)*np.clip((1-t)/0.6,0.03,1)**0.8
    a=np.arange(m)/m*2*np.pi; ring=C[:,None]+b[:,None]*(np.cos(a)[None,:,None]*w[:,None,None])+M[:,None]*(np.sin(a)[None,:,None]*w[:,None,None]*0.4); V.append(ring.reshape(-1,3)); st=rng.integers(1,8); U.append(np.c_[np.tile((st+0.15+0.7*(0.5-0.5*np.cos(a)))/8,seg+1),np.repeat(0.02+0.96*t,m)]); r=np.arange(seg)[:,None]*m; k=np.arange(m)[None]; a0=(r+k).ravel();a1=(r+(k+1)%m).ravel(); F.append(np.r_[np.c_[a0,a0+m,a1+m],np.c_[a0,a1+m,a1]][:,::-1]+o); o+=(seg+1)*m
V=np.vstack(V);F=np.vstack(F);U=np.vstack(U); tex=paint().astype(float)[:,:,::-1]; op=T[T[:,:,3]>200][:,:3].astype(float); tex=(tex-tex.mean((0,1)))/tex.std()*op.std()*1.0+op.mean(0); cv2.imwrite('locks.png',np.clip(tex,0,255).astype(np.uint8))
np.savez('sheet_hair.npz',**D); np.savez('sheet_locks.npz',locks_v=V,locks_f=F,locks_uv=U,locks_n=normals(V,F)); print('locks',len(F))
