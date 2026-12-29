"""Lays the pictures on the pieces. Each camera is one picture; every texel takes the cameras that see it best. Writes hero.npz + sheets."""
import numpy as np, cv2, xatlas, time
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from scipy import ndimage as ni
from raster import fill, view
Z=dict(np.load('parts.npz')); names=sorted({k.rsplit('_',1)[0] for k in Z}); K=3049.; EY=1.7226
SHEETS=dict(gear=(['shirt','cloth','bits','pad','belt','buckle','gloves','upper','laces','mid','tread'],4096),skin=(['head','arms'],2048),hair=(['hair'],2048))
img=lambda p:cv2.imread('ref/'+p)[:,:,::-1].astype(np.float32)
# --- everything that can stand in the way
AV=[];AF=[];o=0;AN=[]
for i,n in enumerate(names): AV.append(Z[n+'_v']);AF.append(Z[n+'_f']+o);AN+=[n]*len(Z[n+'_f']);o+=len(Z[n+'_v'])
AV=np.vstack(AV);AF=np.vstack(AF);AN=np.array(AN)
def rot(t): a=np.radians(t); return np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]])
class Cam:
    def __init__(s,im,turn,scale,cx,cy,W,H,only,mid=(0,0,0),mirror=False,warp=None,gain=1.0,power=3,mask=None,skip=(),lim=None,snap=0):
        s.im=im;s.R=rot(turn);s.k=scale;s.c=(cx,cy);s.mid=np.array(mid);s.m=np.array([-1,1,1]) if mirror else np.ones(3);s.only=only;s.warp=warp;s.gain=gain;s.p=power;s.lim=lim
        s.mask=np.ones(im.shape[:2],np.float32) if mask is None else mask
        s.snap=None
        if snap: # just outside the figure, take its nearest pixel
            dd,(iy,ix)=ni.distance_transform_edt(s.mask<0.5,return_indices=True); s.im=im[iy,ix]; s.mask=(dd<snap).astype(np.float32)
        F=AF[~np.isin(AN,list(skip))]; Q=s.at(AV); D,_,_=fill(Q,F,W,H); s.D0=D; s.D=ni.maximum_filter(D,7) # a margin round whatever stands in front
        s.wh=(W,H)
    def at(s,P): q=(P*s.m-s.mid)@s.R.T; return np.stack([s.c[0]+q[:,0]*s.k,s.c[1]-q[:,1]*s.k,q[:,2]*s.k],1)
    def __call__(s,P,N,name):
        if name not in s.only: return np.zeros((len(P),3)),np.zeros(len(P))
        q=s.at(P); f=((N*s.m)@s.R.T)[:,2]; x=q[:,0].astype(int);y=q[:,1].astype(int); W,H=s.wh; ok=(x>=0)&(y>=0)&(x<W)&(y<H)&(f>0.01); see=np.zeros(len(P)); see[ok]=(s.D0[y[ok],x[ok]]<q[ok,2]+0.007*s.k)&(s.D[y[ok],x[ok]]<q[ok,2]+0.035*s.k)
        u=q[:,:2] if s.warp is None else s.warp(q[:,:2]); mx=u[:,0].astype(np.float32).reshape(1,-1);my=u[:,1].astype(np.float32).reshape(1,-1)
        def rm(a):
            r=[cv2.remap(a,mx[:,i:i+30000],my[:,i:i+30000],cv2.INTER_CUBIC if a.ndim==3 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0) for i in range(0,mx.shape[1],30000)]; return np.concatenate(r,1)[0]
        w=s.gain*np.clip(f,0,1)**s.p*see*(rm(s.mask)>0.95)
        if s.lim: w=w*s.lim(P)
        return np.clip(rm(s.im),0,255),w
def tps(A):
    A=np.array(A,float); f=RBFInterpolator(A[:,:2],A[:,2:],kernel='thin_plate_spline',smoothing=2)
    gx,gy=np.meshgrid(np.arange(0,1101,20),np.arange(0,1101,20)); g=f(np.c_[gx.ravel(),gy.ravel()]).reshape(56,56,2).astype(np.float32)
    def w(u): 
        m=(u[:,0]/20).astype(np.float32),(u[:,1]/20).astype(np.float32); return np.stack([ni.map_coordinates(g[:,:,k],[np.clip(m[1],0,55),np.clip(m[0],0,55)],order=1) for k in (0,1)],1)
    return w
def fg(im,t=11,er=5):
    """the figure without the ground behind, a little eaten; light cloth is nearly as light as the ground, so holes are filled"""
    g=cv2.GaussianBlur(im,(0,0),0.8); bg=g[:,[4]]*0.5+g[:,[-5]]*0.5; lo=np.abs(g-bg).max(-1)>t; hi=np.abs(g-bg).max(-1)>40; m=ni.binary_fill_holes(ni.binary_closing(hi,iterations=2)); near=ni.binary_dilation(m,iterations=14); l,_=ni.label(lo&near); keep=np.unique(l[m]); m=m|(np.isin(l,keep[keep>0])&near); m=ni.binary_opening(ni.binary_fill_holes(m),iterations=2)|hi
    return cv2.erode(m.astype(np.uint8),np.ones((er,er),np.uint8)).astype(np.float32)
face=img('face.png');LB=img('headLB.png');L=LB[:,:657].copy();B=LB[:,660:].copy(); front=img('front.png');back=img('back.png');side_=img('side.png'); det=img('shoe_clean.png')
def _z(x,y): h=Z['head_v']; m=(np.abs(h[:,0]+x)<0.006)&(np.abs(h[:,1]-y)<0.007); return 460-h[m,2].max()*K
_j=[(_z(0.055,EY-(655-399)/K),655,305,622),(_z(0.045,EY-(695-399)/K),695,258,652),(_z(0.063,EY-(600-399)/K),600,345,572)]; print('jaw',np.round(_j))
PROF=tps(_j+[(44,500,50,464),(93,536,86,497),(104,350,93,331),(119,400,97,374),(174,407,189,374),(143,403,150,369),(143,611,147,560),(93,586,90,543),(111,693,93,636),(143,746,136,677),(436,364,443,333),(407,529,397,486),(471,429,479,386),(397,443,383,414),(50,214,34,214),(400,0,371,14),(764,286,646,257),(650,664,545,589),(686,100,580,96),(143,64,135,74),(314,843,271,829),(657,843,571,714),(464,629,480,543)])
BACK=tps([(500,0,343,18),(214,243,80,250),(786,243,608,250),(271,529,129,521),(729,529,547,521),(236,379,93,386),(764,379,586,386),(500,686,350,629),(321,679,186,600),(679,679,493,600),(317,714,164,686),(683,714,521,686),(271,814,143,779),(729,814,543,779),(286,100,150,92),(714,100,550,92)])
def hairmask(im,lo=112):
    g=cv2.GaussianBlur(im,(0,0),1.5); r,gg,b=g[...,0],g[...,1],g[...,2]; return ((r<lo)&(r>=b-6)).astype(np.float32)
HEAD=dict(mid=(0,EY,0),scale=K,cy=399,W=1254,H=1100)
hm=hairmask(face); hm=cv2.morphologyEx(hm,cv2.MORPH_CLOSE,np.ones((5,5)))
def skinny(im): g=cv2.GaussianBlur(im,(0,0),1); return ((g[...,0]-g[...,2]>38)&(g[...,0]>95)).astype(np.uint8)
def er(m,n): return cv2.erode(m.astype(np.float32),np.ones((n,n),np.uint8))
def nots(im,n=11): return 1-cv2.dilate(skinny(im),np.ones((n,n),np.uint8)).astype(np.float32)
def dark(im,y0): m=(cv2.GaussianBlur(im,(0,0),1).max(-1)<88); m[:y0]=0; return 1-cv2.dilate(m.astype(np.uint8),np.ones((13,13),np.uint8)).astype(np.float32)
# the grey stripes come from the front and the back alone, so that they stand once only
_g=((side_.max(-1)>105)&(skinny(side_)==0)).astype(np.uint8); _g[:205]=0;_g[597:]=0;_g[:,:395]=0;_g[:,570:]=0; _g=cv2.dilate(_g,np.ones((9,9),np.uint8)); _g*=(cv2.dilate(skinny(side_),np.ones((3,3),np.uint8))==0).astype(np.uint8); _s=cv2.GaussianBlur(_g.astype(np.float32),(0,0),1.5)[...,None]; plain=side_*(1-_s)+np.array([34,34,43],np.float32)*_s
W0=dict(W=1024,H=1536,cy=1500,scale=800); wear=['shirt','cloth','bits','pad','belt','buckle','gloves','arms']; low=lambda P:(P[:,1]<1.43).astype(float)
gear=[n for n in wear if n!='arms']
cams=[Cam(front,0,cx=512,only=gear,mask=fg(front,er=15)*nots(front),power=3,snap=22,**W0),Cam(back,180,cx=512,only=gear,mask=fg(back,er=15)*nots(back),power=3,snap=22,**W0)]
for M in (False,True): cams+=[Cam(plain,-90,cx=490,only=['shirt'],mask=fg(side_)*nots(side_),gain=0.35,lim=lambda P:np.where(np.abs(P[:,0])>0.185,P[:,1]<1.42,P[:,1]<1.33)*1.0,power=4,mirror=M,**W0),Cam(side_,-90,cx=490,only=[n for n in gear if n!='shirt'],mask=fg(side_)*nots(side_),gain=0.9,power=4,mirror=M,**W0),Cam(side_,-90,cx=490,only=['arms'],mask=er(fg(side_),3)*er(skinny(side_),7),gain=0.8,power=4,mirror=M,**W0)]
wide=lambda P:np.clip((np.abs(P[:,0])-0.046)/0.024,0,1)+(P[:,1]<1.575)
cams+=[Cam(front,0,cx=512,only=['arms'],mask=er(fg(front),3)*er(skinny(front),7),**W0),Cam(back,180,cx=512,only=['arms'],mask=er(fg(back),3)*er(skinny(back),7),**W0),
  Cam(face,0,cx=632,only=['head'],mask=fg(face)*dark(face,760),gain=1.4,power=2,skip=('hair',),**HEAD),
  Cam(L,90,cx=460,only=['head'],lim=wide,mask=fg(LB)[:,:657]*dark(L,690),gain=1.0,warp=PROF,power=4,**HEAD),Cam(L,90,cx=460,only=['head'],lim=wide,mask=fg(LB)[:,:657]*dark(L,690),gain=1.0,warp=PROF,power=4,mirror=True,**HEAD),Cam(B,180,cx=500,only=['head'],mask=fg(LB)[:,660:]*dark(B,740),gain=1.0,warp=BACK,power=4,**HEAD),
  Cam(face,0,cx=632,only=['hair'],gain=1.5,power=3,**HEAD),Cam(L,90,cx=460,only=['hair'],warp=PROF,power=4,**HEAD),Cam(L,90,cx=460,only=['hair'],warp=PROF,power=4,mirror=True,**HEAD),Cam(B,180,cx=500,only=['hair'],warp=BACK,power=4,**HEAD)]
# --- shoes are painted in their own frame
from shoes import J
def unplace(P,N):
    s=np.where(P[:,0]>0,1.0,-1.0); O=np.empty_like(P);M=np.empty_like(N)
    for k in (1.,-1.):
        i=s==k; a=np.radians(k*10); R=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); A=J['foot.'+('L' if k>0 else 'R')]; O[i]=(P[i]-[A[0],-0.012,A[2]])@R/1.07+[0,0,0.062]; M[i]=N[i]@R; O[i,0]*=k; M[i,0]*=k
    return O,M
_w=np.zeros(det.shape[:2],np.uint8); cv2.fillPoly(_w,[np.array([(557,137),(575,135),(610,126),(650,118),(668,121),(670,106),(690,101),(728,105),(728,150),(726,182),(745,208),(770,235),(800,255),(825,270),(838,283),(870,290),(905,294),(925,305),(933,330),(940,338),(941,352),(930,368),(880,378),(830,388),(560,388),(532,380),(531,367),(538,335),(545,325),(546,290),(552,250),(560,225),(564,195),(563,150)],np.int32)],1); INS=cv2.erode(_w,np.ones((7,7),np.uint8))
def shoe(P,N,name):
    p,n=unplace(P,N); g=lambda x,y:cv2.remap(det,x.astype(np.float32).reshape(-1,1024)if 0 else x.astype(np.float32)[None,:32000],y.astype(np.float32)[None,:32000],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)[0]
    def gg(x,y): return np.vstack([g(x[i:i+32000],y[i:i+32000]) for i in range(0,len(x),32000)])
    x,y,z=p.T; sx=531+z*1395; sy=390-y*1395
    # stay inside the drawing: pull towards its middle
    ins=INS; _,(iy,ix)=ni.distance_transform_edt(ins==0,return_indices=True); X=np.clip(sx.astype(int),512,974);Y=np.clip(sy.astype(int),0,392); sx2=ix[Y,X];sy2=iy[Y,X]; off=ins[Y,X]==0; sx=np.where(off,sx2,sx);sy=np.where(off,sy2,sy); a=gg(sx,sy)
    fx=203+(0.29-z)*186+x*1500; fy=395-y*1340-np.clip(0.29-z,0,1)*52*1.0; bx=1150+(-x)*1900; by=389-y*1412
    fr=gg(fx,fy); bk=gg(bx,by); c=a.copy()
    if name in('upper',):
        w=np.clip((n[:,2]-0.45)/0.25,0,1)*(y>0.135)*(z>0.09); c=c*(1-w[:,None])+fr*w[:,None]; w=np.clip((-n[:,2]-0.55)/0.25,0,1)*(z<0.04); c=c*(1-w[:,None])+bk*w[:,None]
        w=np.clip((n[:,1]-0.25)/0.25,0,1)*np.clip((0.036-np.abs(x)-np.clip(z-0.235,0,1)*0.35)/0.003,0,1)*np.clip((z-0.212)/0.003,0,1)*np.clip((0.262-z)/0.003,0,1); c=c*(1-w[:,None])+np.array([226,226,234])*w[:,None]
        ins_=(y>0.13)&(np.hypot(x/0.034,(z-0.060)/0.044)<1.0); c[ins_]=[30,30,34]
    if name=='laces': c=np.tile([34.,34,39],(len(p),1))+n[:,1:2]*14
    if name=='tread': c=np.tile([36.,36,40],(len(p),1))
    if name=='mid': c=np.clip(c,150,255); 
    return c
# --- one sheet at a time
def pack(ns,size):
    A=xatlas.Atlas()
    for n in ns: A.add_uv_mesh((Z[n+'_uv']).astype(np.float32),Z[n+'_f'].astype(np.uint32))
    o=xatlas.PackOptions(); o.padding=4;o.resolution=size;o.bilinear=True;o.create_image=False;A.generate(xatlas.ChartOptions(),o); print('sheet',A.width,A.height,A.atlas_count,round(float(A.utilization),2) if not hasattr(A.utilization,'__len__') else A.utilization); s=max(A.width,A.height); return {n:(A[i][0],A[i][1].astype(np.int64),A[i][2]*[A.width/s,A.height/s]) for i,n in enumerate(ns)}
out={}
import sys
for sh,(ns,size) in SHEETS.items():
    if sh!=sys.argv[1]: continue
    t=time.time(); U=pack(ns,size); im=np.zeros((size,size,3),np.float32); full=np.zeros((size,size),bool); alpha=np.ones((size,size),np.float32)
    for n in ns:
        m,f,uv=U[n]; v=Z[n+'_v'][m];nn=Z[n+'_n'][m]; out.update({n+'_v':v,n+'_n':nn,n+'_f':f,n+'_uv':uv}); _,ID,Bc=fill(np.c_[uv*size,np.zeros(len(uv))],f,size,size); k=ID>=0; full|=k; T=f[ID[k]]; P=(v[T]*Bc[k][:,:,None]).sum(1);N=(nn[T]*Bc[k][:,:,None]).sum(1);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
        if n in('upper','laces','mid','tread'): im[k]=shoe(P,N,n); continue
        C=np.zeros((len(P),3));S=np.zeros(len(P)); a=np.zeros(len(P)); best=np.zeros(len(P)); got=[c(P,N,n) for c in cams if n in c.only]; W=np.stack([g[1] for g in got]); top=W.max(0); W=np.where(W>0,(W/(top+1e-9))**4*W,0); S=W.sum(0); C=sum(g[0]*w[:,None] for g,w in zip(got,W))/(S[:,None]+1e-9)
        if n=='hair': C0=C.copy(); al=np.clip((102-C[:,0])/18,0,1)*(C[:,0]>=C[:,2]-9); al[top<0.02]=1; Y=399-(P[:,1]-EY)*K; al=np.where((Y<150)|((P[:,2]<-0.04)&(Y<520)),1,al); alpha[k]=al; bad=(C[:,0]>125)|(C[:,0]-C[:,2]<0.17*C[:,0]+1)|(C[:,2]>C[:,0]+4)|(top<0.02)
        else: bad=top<(1e-5 if n=='shirt' else 0.03)
        if bad.any():
            # neighbours in space that face alike, asked once per 2 mm
            def cells(i,h):
                q=np.c_[np.round(P[i]/h)+1024,np.round(N[i]*2)+3].astype(np.int64); key=q[:,0]
                for j in range(1,6): key=key*(2048 if j<3 else 8)+q[:,j]
                _,inv,cnt=np.unique(key,return_inverse=True,return_counts=True); m=lambda a:np.stack([np.bincount(inv,a[:,j]) for j in range(3)],1)/cnt[:,None]; return inv,m(P[i]),m(N[i]),m(C[i])
            g=np.flatnonzero(~bad); b=np.flatnonzero(bad); _,gp,gn,gc=cells(g,0.0025); inv,bp,bn,_=cells(b,0.002); d_,i=cKDTree(np.c_[gp,gn*0.03]).query(np.c_[bp,bn*0.03],k=8); w=1/(d_+1e-4)**2; C[b]=((gc[i]*w[:,:,None]).sum(1)/w.sum(1)[:,None])[inv]
        im[k]=C; print(n,k.sum(),'filled in',round(bad.mean(),3))
    _,(iy,ix)=ni.distance_transform_edt(~full,return_indices=True); im=im[iy,ix]
    if sh=='hair': alpha=alpha[iy,ix]; im=np.dstack([im,cv2.GaussianBlur(alpha,(0,0),0.8)*255])
    im=np.clip(im,0,255).astype(np.uint8); cv2.imwrite(sh+'.png',cv2.cvtColor(im,cv2.COLOR_RGBA2BGRA) if im.shape[2]==4 else im[:,:,::-1]); print(sh,round(time.time()-t,1),'s')
np.savez('sheet_'+sys.argv[1]+'.npz',**out)
