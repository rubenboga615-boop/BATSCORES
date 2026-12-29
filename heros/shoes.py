"""High-top trainers. Built along Z in their own frame (heel at 0, toe at .297), then stood under each ankle."""
import numpy as np
from sdf import *
d=np.load('body2.npz'); J=dict(zip(d['names'],d['J']))
K=1395.; px=lambda x:(np.array(x,float)-531)/K; py=lambda y:(390-np.array(y,float))/K
def shoe(h=0.0018):
    g=Grid((-0.075,-0.004,-0.015),(0.075,0.225,0.312),h); u=g.Z; ax=np.abs(g.X)
    # outline from above; the inner side is straighter
    Z=[0,0.02,0.05,0.10,0.15,0.19,0.22,0.25,0.275,0.29,0.297]; out=[0.012,0.030,0.037,0.036,0.042,0.050,0.0525,0.050,0.040,0.026,0.004]; inn=[0.012,0.030,0.036,0.033,0.036,0.045,0.050,0.050,0.042,0.027,0.004]
    from scipy.interpolate import PchipInterpolator as PI; q_=0.5-0.5*np.cos(np.linspace(0,np.pi,60)); q_=q_*0.297; out,inn,Z=list(PI(Z,out)(q_)),list(PI(Z,inn)(q_)),list(q_)
    foot=poly(g.X,u,np.array([(o,z) for o,z in zip(out,Z)]+[(-i,z) for i,z in zip(inn[::-1],Z[::-1])]))
    side=lambda pts: poly(u,g.Y,np.c_[px([p[0] for p in pts]),py([p[1] for p in pts])])
    prof=side([(560,350),(553,300),(556,240),(566,205),(562,150),(575,137),(620,133),(668,130),(684,150),(700,185),(735,205),(765,228),(800,252),(830,274),(860,290),(895,302),(922,318),(934,340),(936,375),(560,375)])
    # narrower toward the collar
    y=g.Y; lim=np.interp(y,[0,0.05,0.09,0.13,0.18,0.20],[0.060,0.055,0.046,0.044,0.047,0.047]).astype(np.float32); upper=smax(smax(prof,foot+0.002,0.030),ax-lim,0.016); upper=smax(upper,0.022-y,0.003)
    # room for the ankle
    zc=px(615); hole=smax(tube_(g.X,u,zc,0.0300,0.0400),0.168-y,0.004); upper=smax(upper,-hole,0.004)
    pad=smax(smax(upper-0.0025,np.maximum(0.158-y,y-0.178),0.004),u-px(655),0.004)
    # panels: toe cap, heel counter, eye stay, collar
    layer=lambda pts,t: smax(upper-t,side(pts),0.0015)
    mud=layer([(790,345),(812,300),(850,312),(905,300),(945,320),(945,350),(790,350)],0.0018); heel=layer([(545,350),(545,235),(600,250),(640,300),(655,350)],0.0018)
    stay=layer([(655,195),(690,185),(745,215),(800,255),(835,285),(815,300),(770,290),(720,262),(690,235),(660,225)],0.0020)
    body=upper
    for q in (mud,heel,stay): body=smin(body,q,0.0006)
    # tongue
    tong=smax(side([(660,170),(664,112),(690,101),(724,106),(728,150),(742,188),(766,218),(796,249),(760,262),(700,215)]),ax-0.0275+0.03*(y-0.15),0.006); body=smin(body,tong,0.002)
    loop=smax(side([(553,215),(548,150),(556,126),(572,126),(574,215)]),ax-0.0095,0.003); body=smin(body,loop,0.002); body=smin(body,pad,0.003)
    # laces
    A=np.array([(731,160),(743,183),(759,205),(777,225),(797,244),(818,260)]); L=np.full(g.n,1.0,np.float32)
    for i,(a,b) in enumerate(A):
        z0,y0=px(a)+0.004,py(b)+0.0035; w=0.026-0.0012*i
        for s in (1,-1):
            p=np.array([s*w,y0-0.007,z0-0.004]); m=np.array([0,y0+0.0025+0.001*s,z0+0.002])
            q=np.array([-s*w,y0-0.007,z0-0.004]) if i==5 else np.array([-s*(w-0.001),py(A[i+1][1])-0.0035,px(A[i+1][0])]) 
            m=(p+q)/2+np.array([0,0.0065+0.0012*s,0.003]); L=np.minimum(L,np.minimum(capsule(g,p,m,0.0023),capsule(g,m,q,0.0023)))
    # sole
    so=foot-0.0045; mid=smax(so,np.maximum(0.009-y,y-0.030-0.004*np.clip((u-0.25)/0.04,0,1)),0.004); mid=smax(mid,-(np.hypot(np.maximum(-so,0)-0.0,(y-0.0265))-0.0012),0.0008); tread=smax(so+0.0012,np.maximum(-y,y-0.0095),0.002); gro=np.abs(((u*1000)%16)-8)/1000-0.0011; tread=np.maximum(tread,-np.maximum(gro,-(so+0.006)))
    spring=0.0
    return {n:g.mesh(q,blur=0.55) for n,q in (('upper',body),('laces',L),('mid',mid),('tread',tread))}
def tube_(x,z,zc,a,b): f=np.sqrt((x/a)**2+((z-zc)/b)**2); return ((f-1)*min(a,b)).astype(np.float32)
BIG=1.07
def place(v,s):
    v=v*[s,1,1]*BIG; a=np.radians(s*10); R=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); q='L' if s>0 else 'R'; o=np.array([0,0,0.062*BIG]); A=J['foot.'+q]; return (v-o)@R.T+[A[0],-0.012,A[2]]
if __name__=='__main__':
    P=shoe(); R={}
    for n,(v,f) in P.items(): R[n+'_v']=np.r_[place(v,1),place(v,-1)]; R[n+'_f']=np.r_[f,f[:,::-1]+len(v)]; R[n+'_l']=np.r_[v,v*[-1,1,1]]
    np.savez('shoes.npz',**R); print({n:len(f) for n,(v,f) in P.items()})
    from raster import view; import cv2
    col=dict(upper=(130,130,145),laces=(70,70,80),mid=(235,235,240),tread=(70,70,80)); V=[];F=[];C=[];o=0
    for n,(v,f) in P.items(): V.append(v);F.append(f+o);o+=len(v);C.append(np.tile(col[n],(len(v),1)))
    V,F,C=np.vstack(V),np.vstack(F),np.vstack(C).astype(float); ims=[view(V,F,turn=q,color=C,W=w,H=400,cx=c,cy=390,scale=K,mid=(0,0,m)) for q,w,c,m in ((-90,460,20,0),(0,260,130,0),(180,260,130,0),(-40,440,220,0.12))]
    cv2.imwrite('shoe.png',np.hstack([cv2.imread('ref/details.png')[:400,510:970,::-1]]+ims)[:,:,::-1])
