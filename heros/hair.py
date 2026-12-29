"""His hair: a dark cap and a few hundred wavy locks that follow a flow over the skull."""
import numpy as np
from scipy.spatial import cKDTree
from matplotlib.path import Path
from raster import normals
rng=np.random.default_rng(7); d=np.load('body2.npz'); V=d['V'];F=d['F'];G=d['G']; K=3049.; EY=1.7226
f=F[G=='body']; T=np.r_[f[:,[0,1,2]],f[:,[0,2,3]]]; N=normals(V,T)
EDGE=Path([(285,228),(330,240),(398,258),(470,300),(505,345),(512,440),(522,478),(556,478),(562,400),(588,366),(650,366),(692,420),(706,520),(716,640),(780,655),(860,655),(960,500),(960,20),(200,20)])
def side(p): return np.c_[632-p[:,2]*K, 399-(p[:,1]-EY)*K]
def vol(p):
    Y=399-(p[:,1]-EY)*K; X=632-p[:,2]*K; v=np.interp(Y,[60,150,230,330,420,520,650],[31,30,27,19,11,8,4]); front=np.clip((430-X)/120,0,1)*np.clip((290-Y)/60,0,1); return (v+7*front)/1000
CROWN=np.array([0.012,1.818,-0.066])
def flow(p,n):
    """which way hair lies at a place: round the crown like a whirl, over the top forward and aside from the parting, down at the sides"""
    o=p-CROWN; r=np.linalg.norm(o,axis=1,keepdims=True); o=o/(r+1e-9); Y=399-(p[:,1]-EY)*K; whirl=np.cross(n,o)*np.clip(1-r/0.07,0,1)*1.3; o=o+whirl
    z=p[:,2]; fz=np.clip((z+0.03)/0.07,0,1)[:,None]; high=np.clip((330-Y)/110,0,1)[:,None]; part=np.where(p[:,0:1]>0.030,1.0,-1.0)
    sweep=np.c_[part[:,0],np.where(np.abs(p[:,0])>0.05,-0.7,0.10),np.interp(z,[0.0,0.06],[0.75,-0.10])]; dn=np.c_[np.zeros(len(p)),-np.ones(len(p)),-0.45*np.ones(len(p))]
    low=np.clip((Y-190)/120,0,1)[:,None]; t=o*(1-high*fz*0.9)+sweep*high*fz*1.6+dn*low*(1-high*fz)*1.2; t-=(t*n).sum(1,keepdims=True)*n; return t/(np.linalg.norm(t,axis=1,keepdims=True)+1e-9)
def build(count=900,seg=13):
    # places on the skull, evenly spread
    c=V[T].mean(1); m=EDGE.contains_points(side(c))&(c[:,1]>1.63)&(np.abs(c[:,0])<0.083); 
    ear=(np.abs(c[:,0])>0.069)&(np.abs(632-c[:,2]*K-620)<75)&(399-(c[:,1]-EY)*K>362); m&=~ear; tt=T[m]; A=np.linalg.norm(np.cross(V[tt[:,1]]-V[tt[:,0]],V[tt[:,2]]-V[tt[:,0]]),axis=1); 
    def pick(n):
        i=rng.choice(len(tt),n*8,p=A/A.sum()); r=rng.random((n*8,2)); r=np.where(r.sum(1,keepdims=True)>1,1-r,r); w=np.c_[1-r.sum(1),r]; p=(V[tt[i]]*w[:,:,None]).sum(1); q=(N[tt[i]]*w[:,:,None]).sum(1); q/=np.linalg.norm(q,axis=1,keepdims=True)
        got=[0]; dist=np.linalg.norm(p-p[0],axis=1)
        for _ in range(n-1): j=int(dist.argmax()); got.append(j); dist=np.minimum(dist,np.linalg.norm(p-p[j],axis=1))
        return p[got],q[got]
    # the cap
    use=np.unique(tt); cap=V[use]+N[use]*(vol(V[use])*0.55)[:,None]; remap=np.full(len(V),-1); remap[use]=np.arange(len(use)); VV=[cap];FF=[remap[tt]];UV=[np.c_[np.full(len(use),0.03),np.full(len(use),0.5)]];off=len(cap)
    skull=cKDTree(V[np.unique(T)]); si=np.unique(T)
    p,n=pick(count); L=np.interp(399-(p[:,1]-EY)*K,[80,200,300,420,640],[0.085,0.078,0.058,0.040,0.030])*rng.uniform(0.8,1.2,count); X=632-p[:,2]*K; Y=399-(p[:,1]-EY)*K
    wide=np.interp(Y,[80,250,420,640],[0.0112,0.0104,0.0074,0.0056])*rng.uniform(0.8,1.25,count)
    over=(X>520)&(X<705)&(Y<372); L=np.where(over,np.minimum(L,np.maximum(0.016,(385-Y)/K*1.15)),L); fore=(p[:,2]>0.035)&(Y>150); L=np.where(fore,np.minimum(L,0.062),L)
    for k in range(count):
        q=p[k].copy(); nn=n[k].copy(); level=rng.uniform(0.40,1.0); flick=rng.uniform(-0.01,0.045)*(1.0 if Y[k]<480 else 0.4); ph=rng.uniform(0,6.28); amp=rng.uniform(0.45,1.05)*np.interp(Y[k],[200,420],[1,0.45]); turns=rng.uniform(0.6,1.05)*np.sign(rng.random()-0.35); P=[];NN=[]
        if Y[k]<330:
            q=q-flow(q[None],nn[None])[0]*L[k]*0.28
        step=L[k]/seg
        for i in range(seg+1):
            t=i/seg; _,j=skull.query(q); s=si[j]; nn=N[s]; h=vol(q[None])[0]*(0.30+(level-0.30)*np.sin(np.pi*min(1,t*0.62+0.12))**0.8); base=q-nn*((q-V[s])@nn); at=base+nn*h
            at=at+nn*max(0,t-0.72)*flick
            P.append(at); NN.append(nn); fl=flow(base[None],nn[None])[0]; b=np.cross(nn,fl); a=amp*np.sin(ph+turns*6.28*t)+0.5*amp*t*turns; q=base+(fl*np.cos(a)+b*np.sin(a))*step
        P=np.array(P); P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4; NN=np.array(NN); D=np.gradient(P,axis=0); D/=np.linalg.norm(D,axis=1,keepdims=True); B=np.cross(NN,D); B/=np.linalg.norm(B,axis=1,keepdims=True); NN=np.cross(D,B); t=np.linspace(0,1,seg+1); w=wide[k]*np.minimum(1,0.45+t*2.5)*np.clip((1-t)/0.45,0.05,1)**0.75; 
        m_=6; a=np.arange(m_)/m_*2*np.pi; ring=P[:,None]+B[:,None]*(np.cos(a)[None,:,None]*w[:,None,None]*0.5)+NN[:,None]*(np.sin(a)[None,:,None]*w[:,None,None]*0.27)
        strip=rng.integers(1,8); u=(strip+0.08+0.84*(0.5-0.5*np.cos(a)))/8; VV.append(ring.reshape(-1,3)); UV.append(np.c_[np.tile(u,seg+1),np.repeat(0.02+t*0.96,m_)]); i=np.arange(seg)[:,None]*m_; j=np.arange(m_)[None]; j2=(j+1)%m_; a0=(i+j).ravel();a1=(i+j2).ravel();b0=a0+m_;b1=a1+m_; FF.append(np.r_[np.c_[a0,b0,b1],np.c_[a0,b1,a1]][:, ::-1]+off); off+=(seg+1)*m_
    return np.vstack(VV),np.vstack(FF),np.vstack(UV)
def paint(h=512):
    """eight strips of strands, drawn along"""
    im=np.zeros((h,h,3)); lo,mid,hi=np.array([26,17,14.]),np.array([74,51,42.]),np.array([136,100,84.]); y=np.linspace(0,1,h)
    for s in range(8):
        w=h//8; x=np.linspace(0,1,w); g=np.zeros((h,w)); 
        for _ in range(26): c=rng.random(); a=rng.uniform(-0.9,1); g+=a*np.exp(-((x[None]-c-0.03*np.sin(y[:,None]*rng.uniform(2,6)+rng.uniform(0,6)))/rng.uniform(0.012,0.05))**2)
        light=np.exp(-((y-0.42)/0.22)**2)*0.42+0.05; round_=1-1.5*np.abs(x-0.5)**1.6; v=0.40*round_+0.16*g*0.8+light[:,None]*round_-0.10; v*=np.interp(y,[0,0.15,0.9,1],[0.45,1,1,0.8])[:,None]; v=np.clip(v,0,1)[:,:,None]
        c=np.where(v<0.45,lo+(mid-lo)*v/0.45,mid+(hi-mid)*(v-0.45)/0.55); im[:,s*w:(s+1)*w]=lo*1.15 if s==0 else c
    return np.clip(im,0,255).astype(np.uint8)
if __name__=='__main__':
    v,f_,uv=build(); tex=paint(); np.savez('hair.npz',v=v,f=f_,uv=uv,tex=tex); print(len(f_))
    from raster import view; import cv2
    keep=np.isin(G,['body','helper-l-eye','helper-r-eye']); q=F[keep]; tb=np.r_[q[:,[0,1,2]],q[:,[0,2,3]]]; A=np.r_[V,v];B=np.r_[tb,f_+len(V)]; t2=tex.copy(); full=np.vstack([t2,np.full((8,512,3),(225,180,155),np.uint8)]); u2=np.r_[np.tile([0.5,0.995],(len(V),1)),uv*[1,512/520]]
    ims=[view(A,B,turn=a,tex=full,uv=u2,W=480,H=520,cx=240,cy=290,scale=1750,mid=(0,1.70,0)) for a in (0,90,180,-35)]
    r=[cv2.resize(cv2.imread(p)[y0:y0+h,x0:x0+w],(480,520)) for p,x0,y0,w,h in (('ref/face.png',160,0,920,1000),('ref/headLB.png',0,0,672,728),('ref/headLB.png',673,0,639,692),('ref/head34.png',230,0,860,932))]
    cv2.imwrite('hair.png',np.vstack([np.hstack(r)[:,:,::-1],np.hstack(ims)])[:,:,::-1])
