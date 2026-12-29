"""Looks at the finished hero from any side, alpha respected."""
import numpy as np, cv2
from raster import fill
SH=dict(gear=['shirt','cloth','bits','pad','belt','buckle','gloves','upper','laces','mid','tread'],skin=['head','arms'],hair=['hair'],locks=['locks'])
D={k:v for s in SH for k,v in np.load(f'sheet_{s}.npz').items()}; TX={k:cv2.imread(k+'.png',-1) for k in SH}
def shot(turn,scale,cx,cy,W,H,mid=(0,0,0),aa=2,shade=0.35):
    a=np.radians(turn); R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]); W*=aa;H*=aa; im=np.full((H,W,3),(218,208,205),float); Z=np.full((H,W),-1e9)
    for s,ns in SH.items():
        for n in ns:
            if n+'_v' not in D: continue
            q=(D[n+'_v']-np.array(mid))@R.T; P=np.stack([(cx+q[:,0]*scale)*aa,(cy-q[:,1]*scale)*aa,q[:,2]],1); f=D[n+'_f']
            for back in ((1,0) if s=='hair' else (0,)):
                g=np.cross(P[f[:,1]]-P[f[:,0]],P[f[:,2]]-P[f[:,0]])[:,2]; ff=f[g>0] if back else f[g<=0]
                z,ID,B=fill(P,ff,W,H); m=(ID>=0)&(z>Z); T=ff[ID[m]]; uv=(D[n+'_uv'][T]*B[m][:,:,None]).sum(1); t=TX[s]; h=t.shape[0]; c=t[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*h).astype(int),0,h-1)].astype(float); N=(D[n+'_n'][T]*B[m][:,:,None]).sum(1)@R.T; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; l=1-shade+shade*1.25*np.clip(N@np.array([-0.3,0.45,0.84]),0,1)
                y,x=np.nonzero(m)
                if t.shape[2]==4: k=c[:,3]>127; y,x,c,l=y[k],x[k],c[k],l[k]
                im[y,x]=np.clip(c[:,:3]*l[:,None],0,255); Z[y,x]=z[y,x]
    return cv2.resize(im.astype(np.uint8),(W//aa,H//aa),interpolation=cv2.INTER_AREA)
if __name__=='__main__':
    r=lambda p:cv2.imread('ref/'+p)
    a=[r('front.png')[:,112:912]]+[shot(t,800,400,1500,800,1536) for t in (0,-90,180)]; cv2.imwrite('o.png',cv2.resize(np.hstack(a),None,fx=0.75,fy=0.75,interpolation=cv2.INTER_AREA))
    h=[shot(t,3049*.6,330,240,660,600,mid=(0,1.7226,0)) for t in (0,-40,90,180)]; h2=[cv2.resize(i,(660,600)) for i in (r('face.png')[:1000,82:1182],r('head34.png')[:1000,82:1182],r('headLB.png')[:600,:660],r('headLB.png')[:600,652:])]; cv2.imwrite('o2.png',np.vstack([np.hstack(h2),np.hstack(h)]))
