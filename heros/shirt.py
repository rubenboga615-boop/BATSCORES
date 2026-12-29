"""T-shirt and gloves, laid over the body."""
import numpy as np
from sdf import *
from pants import fx,fy,sz,S
d=np.load('body2.npz'); V=d['V'];F=d['F'];G=d['G'];J=dict(zip(d['names'],d['J']));JT=dict(zip(d['names'],d['Jt'])); fb=F[G=='body']; TB=np.r_[fb[:,[0,1,2]],fb[:,[0,2,3]]]
def shirt(h=0.003):
    g=Grid((-0.33,fy(612),-0.20),(0.33,fy(196),0.17),h); b=solid(g,V,TB,blur=2.2); y=1500-g.Y*S; X=-np.abs(g.X); px=512+X*S
    # hem of the sleeve: a line on the picture; only the arm is cut
    a=np.array([276,408.]); c=np.array([362,434.]); n=np.array([-(c-a)[1],(c-a)[0]])/np.hypot(*(c-a)); hem=((px-a[0])*n[0]+(y-a[1])*n[1])/S; sep=(np.interp(y,[380,440,480,520],[368,362,357,350]).astype(np.float32)-px)/S
    loose=0.0075+0.006*np.clip(1-np.abs(hem)/0.10,0,1)*(sep>0)
    s=b-loose; s=np.maximum(s,np.minimum(hem,sep)); band=smax(b-loose-0.002,np.maximum(np.minimum(hem,sep),-hem-0.017),0.001); s=np.where(sep>0,smin(s,np.where(sep>0,band,1),0.001),s)
    s=np.maximum(s,fy(604)-g.Y)
    t_=np.clip((g.Z+0.055)/0.06,0,1); yc=fy(206+t_*(4+53*np.sqrt(np.clip(1-(g.X/0.0865)**2,0,1)))).astype(np.float32); neck=(g.Y-yc)*0.8; near=np.abs(g.X)-0.092
    s=smax(s,np.minimum(neck,-near),0.003); rib=smax(smax(b-0.0105,np.maximum(neck-0.002,-neck-0.024),0.002),near,0.002); s=smin(s,rib,0.0015); s=np.maximum(s,-np.maximum(b-0.0035,-neck-0.012))
    v,f=g.mesh(s,blur=0.8)
    # widths and depth as on the pictures, below the arms
    py=1500-v[:,1]*S; px=512+v[:,0]*S; T=np.array([[400,143],[440,140],[480,127],[520,121],[560,123],[600,129]],float); C=np.array([[320,574],[360,597],[400,603],[440,601],[480,599],[520,595],[560,596],[600,592]],float)
    tr=np.abs(px-512)<np.interp(py,[380,440,480,520],[144,150,155,162]); rows=np.arange(300,606,6); hw=[];zf=[]
    for r in rows:
        m=tr&(np.abs(py-r)<4); hw.append(np.abs(v[m,0]).max()*S); zf.append(v[m&(np.abs(v[:,0])<0.12),2].max()*S+490)
    k=np.interp(rows,T[:,0],T[:,1])/np.array(hw); k=np.clip(k,0.9,1.13); k=1+(k-1)*np.clip((rows-385)/50,0,1); dz=np.interp(rows,C[:,0],C[:,1])-np.array(zf); dz*=np.clip((rows-300)/60,0,1)
    from scipy.ndimage import gaussian_filter1d as gf; k=gf(k,2);dz=gf(dz,2); print('width',k.round(2)[::6],'depth',dz.round()[::6])
    kk=np.where(tr,np.interp(py,rows,k),1); v[:,0]*=kk; q=np.clip((v[:,2]+0.06)/0.12,0,1)*np.clip((0.178-np.abs(v[:,0]))/0.05,0,1); v[:,2]+=np.where(tr,np.interp(py,rows,dz)/S*q,0); return v,f
def glove(s,h=0.0013):
    q='L' if s>0 else 'R'; w=J['wrist.'+q]; tip=JT['finger3-3.'+q]; g=Grid(np.minimum(w,tip)-[0.075,0.03,0.075],np.maximum(w,tip)+[0.075,0.055,0.075],h); b=solid(g,V,TB,blur=0.8)
    u=tip-w; u/=np.linalg.norm(u); fa=J['wrist.'+q]-J['lowerarm01.'+q]; fa/=np.linalg.norm(fa)
    k=b-0.0026
    # fingers end past the middle joint, each across its own bone
    gone=np.full(g.n,-1.0,np.float32)
    for i in range(1,6):
        a=J[f'finger{i}-2.{q}']; e=JT[f'finger{i}-2.{q}'] if i>1 else JT[f'finger{i}-2.{q}']; t=e-a; l=np.linalg.norm(t); t/=l; c=a+t*l*(0.30 if i>1 else 0.35); along=(g.X-c[0])*t[0]+(g.Y-c[1])*t[1]+(g.Z-c[2])*t[2]; o=JT[f'finger{i}-3.{q}']+t*0.02; r=capsule(g,c,o,0.0135 if i>1 else 0.018); gone=np.maximum(gone,np.minimum(along,-r))
        hem=smax(smax(b-0.0042,np.maximum(along,-along-0.006),0.001),r,0.001); k=smin(k,hem,0.001)
    k=np.maximum(k,gone)
    up=(g.X-w[0])*fa[0]+(g.Y-w[1])*fa[1]+(g.Z-w[2])*fa[2]; k=np.maximum(k,-up-0.030)
    cuff=smax(b-0.0062,np.maximum(-up-0.030,up-0.012),0.003); k=smin(k,cuff,0.001)
    # knuckles: on the side away from the palm
    side=J['finger2-1.'+q]-J['finger5-1.'+q]; dors=np.cross(side,u)*s; dors/=np.linalg.norm(dors); palm=V[np.unique(fb)]; 
    parts=[]
    R=np.stack([side/np.linalg.norm(side),u-(u@side)*side/(side@side),dors],1); R/=np.linalg.norm(R,axis=0); lift=[]
    for i in range(2,6):
        c=J[f'finger{i}-1.{q}']; al=np.clip([(palm[(np.abs((palm-c)@R[:,0])<0.006)&(np.abs((palm-c)@R[:,1])<0.006)]-c)@R[:,2]],None,None); top=al.max() if al.size else 0.012; lift.append(top); parts.append(ellipsoid(g,c+R[:,2]*(top+0.001)-R[:,1]*0.002,(0.0088,0.0135,0.0072),R))
    m=np.mean([J[f'finger{i}-1.{q}'] for i in range(2,6)],0); base=smax(b-0.0052,ellipsoid(g,m+R[:,2]*np.mean(lift),(0.046,0.019,0.013),R),0.002); kn=base
    for p in parts: kn=smin(kn,p,0.0015)
    c=w*0.45+m*0.55; loc=[(g.X-c[0])*R[0,i]+(g.Y-c[1])*R[1,i]+(g.Z-c[2])*R[2,i] for i in range(3)]; plate=smax(b-0.0055,np.maximum(np.maximum(np.abs(loc[0])-0.021+0.15*loc[1],np.abs(loc[1])-0.013),-loc[2]),0.002)
    tab=smax(b-0.0085,np.maximum(np.maximum(np.abs(up+0.009)-0.017,np.abs(loc[0]-0.004)-0.020),-loc[2]),0.002)
    k=smin(smin(smin(k,kn,0.001),plate,0.001),tab,0.001); return g.mesh(k,blur=0.6)
if __name__=='__main__':
    P={'shirt':shirt()}
    a,b=glove(1),glove(-1); P['gloves']=(np.r_[a[0],b[0]],np.r_[a[1],b[1]+len(a[0])])
    np.savez('shirt.npz',**{n+'_'+k:x for n,(v,f) in P.items() for k,x in (('v',v),('f',f))}); print({n:len(f) for n,(v,f) in P.items()})
    from raster import view; import cv2
    VV=[V];FF=[TB];C=[np.tile([235,195,170],(len(V),1))];o=len(V)
    for n,c in (('shirt',(120,120,140)),('gloves',(110,110,120))): v,f=P[n]; VV.append(v);FF.append(f+o);o+=len(v);C.append(np.tile(c,(len(v),1)))
    A,B,C=np.vstack(VV),np.vstack(FF),np.vstack(C).astype(float); r=cv2.imread('ref/front.png')[180:640,232:792,::-1]
    hide=(A[:,1]<1.555)&(np.arange(len(A))<len(V))&(np.abs(A[:,0])<0.17); B=B[~hide[B].all(1)]; ims=[view(A,B,turn=q,color=C,W=560,cx=280,H=460,cy=1500-180) for q in (0,-90,180)]; mm=(ims[0]!=np.array([205,208,218])).any(-1,keepdims=True); top=np.hstack([r,np.where(mm,ims[0]*0.5+r*0.5,r).astype(np.uint8)]+ims)
    h=a[0].mean(0); H=[view(A,B,turn=q,color=C,W=560,H=500,cx=280,cy=250,scale=2300,mid=h) for q in (0,-90,90,180,45)]
    cv2.imwrite('o.png',np.vstack([top,np.hstack(H)])[:,:,::-1])
