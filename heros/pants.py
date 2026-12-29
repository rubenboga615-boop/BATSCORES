"""Trousers with pockets, knee pads, belt. His right leg is measured on the reference (picture left); the left mirrors it."""
import numpy as np
from sdf import *
S=800.
fx=lambda v:(np.array(v,float)-512)/S; fy=lambda v:(1500-np.array(v,float))/S; sz=lambda v:(np.array(v,float)-490)/S
SY=np.array([[560,558],[590,588],[640,640],[765,786],[918,937],[990,1003],[1100,1118],[1235,1240],[1305,1325],[1345,1365],[1400,1412],[1510,1512]],float)
side_to_front=lambda y:np.interp(y,SY[:,1],SY[:,0])
# front: y, outer, inner x
LF=np.array([[640,379,512],[700,362,512],[760,350,512],[800,345,506],[840,343,499],[880,340,489],[920,336,479],[960,334,470],[1000,340,456],[1040,343,451],[1080,334,439],[1120,325,432],[1160,322,432],[1200,317,425],[1240,311,418],[1280,298,408],[1300,301,402],[1318,316,388],[1338,309,367],[1352,316,360],[1420,317,359]],float)
LS=np.array([[600,414,596],[640,410,602],[680,394,600],[720,394,592],[760,404,578],[800,410,570],[840,409,567],[880,409,560],[920,412,552],[960,414,545],[1000,415,530],[1040,407,514],[1080,394,505],[1120,387,497],[1160,380,490],[1200,379,485],[1240,380,484],[1280,380,484],[1305,382,484],[1325,395,476],[1352,393,466],[1372,400,460],[1440,401,459]],float); LS[:,0]=side_to_front(LS[:,0])
TW=np.array([[590,132],[640,133],[680,147],[720,152],[760,160],[800,168]],float)
def table(g,T,conv): y=1500-g.Y*S; return [conv(np.interp(y,T[:,0],T[:,i])).astype(np.float32) for i in range(1,T.shape[1])]
def tube(u,v,cu,cv,a,b,n=2.4):
    p,q=np.abs((u-cu)/a),np.abs((v-cv)/b); f=(p**n+q**n)**(1/n); r=np.sqrt((u-cu)**2+(v-cv)**2); return np.where(f>1e-3,r*(1-1/np.maximum(f,1e-3)),-np.minimum(a,b)).astype(np.float32)
def build(h=0.0032):
    g=Grid((-0.30,0.10,-0.20),(0.03,1.16,0.18),h)
    xo,xi=table(g,LF,fx); zb,zf=table(g,LS,sz); y=1500-g.Y*S
    leg=tube(g.X,g.Z,(xo+xi)/2,(zb+zf)/2,(xi-xo)/2,(zf-zb)/2); leg=np.maximum(leg,(g.Y-fy(700)))
    w=np.interp(y,TW[:,0],TW[:,1]).astype(np.float32)/S; hip=tube(g.X,g.Z,0*g.X,(zb+zf)/2,w,(zf-zb)/2,2.6); hip=np.maximum(hip,fy(778)-g.Y)
    wrap=np.minimum(leg,hip)  # what things lie on
    cloth=smin(leg,hip,0.030); cloth=np.maximum(cloth,g.Y-fy(606)); cloth=np.maximum(cloth,fy(1392)-g.Y)
    out=[("cloth",cloth)]
    box=lambda y0,y1,z0,z1,yy=g.Y: np.maximum(np.maximum(g.Y-fy(y0),fy(y1)-g.Y),np.maximum(sz(z0)-g.Z,g.Z-sz(z1)))
    outer=g.X-(xo+xi)/2+0.004
    def patch(y0,y1,z0,z1,t,r=0.006,keep=None): return smax(smax(wrap-t,box(y0,y1,z0,z1),r),np.maximum(outer if keep is None else keep,-wrap-0.012),0.004)
    # cargo pocket: bag, pleat, flap
    bag=patch(785,918,412,545,0.020,0.010); pleat=patch(790,914,452,492,0.0235,0.004); flap=patch(764,816,407,550,0.0265,0.005); tab=patch(806,828,464,484,0.029,0.003)
    calf=smin(patch(1120,1233,400,480,0.013,0.008),patch(1124,1230,424,452,0.016,0.004),0.002); cflap=patch(1103,1148,396,484,0.019,0.005)
    strap=patch(724,752,440,540,0.010,0.004); hang=patch(640,730,520,545,0.006,0.004)
    bits=bag
    for q in (pleat,flap,tab,calf,cflap,strap,hang): bits=smin(bits,q,0.0025)
    # hip pocket flap and bag at the back
    bk=lambda x0,x1,y0,y1,t,r: smax(smax(wrap-t,np.maximum(np.maximum(g.Y-fy(y0),fy(y1)-g.Y),np.maximum(-g.X+fx(x0),g.X-fx(x1))),r),np.maximum(g.Z-(zb+zf)/2,-wrap-0.010),0.003)
    bits=smin(bits,bk(388,474,650,682,0.008,0.004),0.002); bits=smin(bits,bk(393,470,655,770,0.0035,0.004),0.002)
    out.append(("bits",bits))
    # knee pad: a shell with a rim, over cloth, and the strap round the back
    zm=(zb+zf)/2; front=-(g.Z-zm)+0.012
    plan=np.array([(362,990),(412,990),(430,1012),(432,1050),(418,1088),(400,1101),(376,1101),(352,1080),(343,1045),(346,1010)],float); pts=np.c_[fx(plan[:,0]),fy(plan[:,1])]
    p=poly(g.X,g.Y,pts); cx,cy=fx(388),fy(1045); dome=np.clip(1-((g.X-cx)/0.062)**2-((g.Y-cy)/0.075)**2,0,1)
    pad=smax(smax(wrap-(0.016+0.012*dome),p+0.008,0.007),np.maximum(front,-wrap-0.012),0.004); rim=smax(smax(wrap-0.0165,np.abs(p+0.004)-0.0055,0.004),np.maximum(front,-wrap-0.012),0.004); base=smax(smax(wrap-0.009,p-0.006,0.004),np.maximum(front,-wrap-0.012),0.004)
    pad=smin(smin(pad,rim,0.002),base,0.002)
    for (rx,ry) in [(360,1004),(416,1004),(350,1044),(426,1044),(364,1082),(410,1082)]: pad=smin(pad,smax(smax(wrap-0.0215,np.sqrt((g.X-fx(rx))**2+(g.Y-fy(ry))**2)-0.0038,0.002),np.maximum(front,-wrap),0.002),0.001)
    band=smax(smax(wrap-0.0055,np.maximum(g.Y-fy(1022),fy(1060)-g.Y),0.003),-wrap-0.008,0.002)
    out.append(("pad",smin(pad,band,0.002)))
    parts={}
    for n,d in out: parts[n]=g.mesh(d,blur=0.7 if n!='cloth' else 1.1)
    # belt: both halves at once
    b=Grid((-0.20,fy(660),-0.16),(0.20,fy(580),0.18),0.0022); zb,zf=table(b,LS,sz); w=np.interp(1500-b.Y*S,TW[:,0],TW[:,1]).astype(np.float32)/S; t=tube(b.X,b.Z,0*b.X,(zb+zf)/2,w-0.004,(zf-zb)/2-0.002,2.6); yy=lambda a,c:np.maximum(b.Y-fy(a),fy(c)-b.Y); ax=np.abs(b.X)
    band=smax(smax(t-0.0085,yy(598,636),0.002),-t-0.004,0.002); f=-b.Z; k=b.Z
    loop=smax(smax(t-0.0135,np.maximum(np.abs(ax-0.110)-0.0145,yy(595,642)),0.003),-t-0.004,0.002)
    buckle=smax(smax(t-0.0165,np.maximum(ax-0.037,yy(600,643)),0.004),np.maximum(f,-t-0.004),0.002); notch=np.maximum(np.maximum(0.012-ax,ax-0.020),np.maximum(f,-(np.abs(b.Y-fy(621))-0.015))); buckle=np.maximum(buckle,-np.maximum(np.maximum(ax-0.012,0.0125-np.abs(b.Y-fy(621.5)-0.0)),0.012-t))
    plate=smax(smax(t-0.0130,np.maximum(ax-0.022,yy(596,640)),0.003),np.maximum(k,-t-0.004),0.002)
    parts["belt"]=b.mesh(smin(smin(band,loop,0.001),plate,0.001),blur=0.5); parts["buckle"]=b.mesh(buckle,blur=0.5)
    full={}
    for n,(v,f_) in parts.items():
        if n in("belt","buckle"): full[n]=(v,f_); continue
        if n=='cloth':
            # his two halves meet in the middle: rebuild as one solid
            continue
        m=v*[-1,1,1]; full[n]=(np.r_[v,m],np.r_[f_,f_[:,::-1]+len(v)])
    G2=Grid((-0.297,0.10,-0.20),(0.297,1.16,0.18),h); X=-np.abs(G2.X); g=G2; xo,xi=table(g,LF,fx); zb,zf=table(g,LS,sz); leg=tube(X,g.Z,(xo+xi)/2,(zb+zf)/2,(xi-xo)/2,(zf-zb)/2); leg=np.maximum(leg,(g.Y-fy(700))); y=1500-g.Y*S; w=np.interp(y,TW[:,0],TW[:,1]).astype(np.float32)/S; hip=np.maximum(tube(X,g.Z,0*X,(zb+zf)/2,w,(zf-zb)/2,2.6),fy(778)-g.Y)
    c=np.maximum(np.maximum(smin(leg,hip,0.030),g.Y-fy(606)),fy(1392)-g.Y); full["cloth"]=g.mesh(c,blur=1.1); return full
if __name__=='__main__':
    import time; t=time.time(); P=build(); np.savez('pants.npz',**{n+'_'+k:a for n,(v,f) in P.items() for k,a in (('v',v),('f',f))}); print({n:len(f) for n,(v,f) in P.items()},time.time()-t)
    from raster import view; import cv2
    V=[];F=[];C=[];o=0; col={'cloth':(120,120,135),'bits':(140,140,155),'pad':(90,90,100),'belt':(80,80,90),'buckle':(170,170,180)}
    for n,(v,f) in P.items(): V.append(v);F.append(f+o);o+=len(v);C.append(np.tile(col[n],(len(v),1)))
    V,F,C=np.vstack(V),np.vstack(F),np.vstack(C).astype(float)*1.5; a=[view(V,F,turn=q,color=C,W=560,cx=280,H=960,cy=1510-560) for q in (0,-90,-40,180)]; r=cv2.imread('ref/front.png')[560:1520,232:792,::-1]
    cv2.imwrite('o.png',np.hstack([r]+a)[:,:,::-1])
