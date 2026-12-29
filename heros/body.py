"""His body, bare, standing as in the reference front view. Writes body.npz."""
import numpy as np, sys
from human import *
V0,T,F,FT,G=load(); V=V0.copy(); m='macrodetails/'
MUS=float(1.0); 
for k,w in {m+'caucasian-male-young':1, m+'universal-male-young-maxmuscle-averageweight':0.62, m+'universal-male-young-averagemuscle-averageweight':0.38,
  m+'height/male-young-maxmuscle-averageweight-maxheight':0.30, m+'proportions/male-young-maxmuscle-averageweight-idealproportions':0.55}.items(): target(V,k,w)
ADJ={'torso/torso-vshape-incr':0.35,'torso/torso-muscle-pectoral-incr':0.15,'head/head-rectangular':0.35,'chin/chin-width-incr':0.25,'chin/chin-prominent-incr':0.2,'neck/neck-scale-horiz-incr':0.1}
import json,os
if os.path.exists('adj.json'): ADJ.update(json.load(open('adj.json')))
for k,w in ADJ.items():
    target(V,k,w)
    if '/l-' in k: target(V,k.replace('/l-','/r-'),w)
V=V*0.1; J=joints(V)
# scale to size: crown of the skull at 1.815 with 0.03 of sole under him
b=np.unique(F[G=='body']); lo,hi=V[b,1].min(),V[b,1].max(); s=(1.815-0.03)/(hi-lo); V=(V-[0,lo,0])*s+[0,0.03,0]; J=joints(V)
names=list(S['bones']); par={n:S['bones'][n]['parent'] for n in names}
W=np.zeros((len(V),len(names)),np.float32)
for i,n in enumerate(names):
    for v,w in WJ.get(n,[]): W[v,i]+=w
W/=np.maximum(W.sum(1,keepdims=True),1e-9); W[W.sum(1)==0,names.index('root')]=1
def rot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); c=np.cross(a,b); d=a@b; K=np.array([[0,-c[2],c[1]],[c[2],0,-c[0]],[-c[1],c[0],0]]); return np.eye(3)+K+K@K/(1+d)
order=[]; 
def visit(n):
    order.append(n)
    for c in names:
        if par[c]==n: visit(c)
visit('root'); H={n:bone(J,n) for n in names}
# where limbs must point: (from joint, to joint, direction for his left)
def pose(P):
    """P: bone -> (joint that must lie along it, direction). Returns posed points, joints, and each bone's matrix."""
    M={}
    for n in order:
        A=np.eye(4) if par[n] is None else M[par[n]].copy()
        if n in P:
            to,d=P[n]; h=(A@np.r_[H[n],1])[:3]; e=(A@np.r_[J[to],1])[:3]; R=rot(e-h,np.array(d,float)); X=np.eye(4); X[:3,:3]=R; X[:3,3]=h-R@h; A=X@A
        M[n]=A
    MM=np.stack([M[n] for n in names]); Q=np.einsum('vb,bij->vij',W,MM); return np.einsum('vij,vj->vi',Q,np.c_[V,np.ones(len(V))])[:,:3],M
px=lambda x,y,z: np.array([(x-512)/800,(1500-y)/800,(z-490)/800])
# Joints measured on the front view (x, y) and the side view (z), his left side.
AT={'upperarm01.L____head':px(655,316,452),'lowerarm01.L____head':px(759,497,440),'wrist.L____head':px(833,658,463),
    'upperleg01.L____head':px(588,690,492),'lowerleg01.L____head':px(640,1040,476),'foot.L____head':px(686,1404,432)}
for k,v in list(AT.items()): AT[k.replace('.L_','.R_')]=v*[-1,1,1]
AT.update({'root____head':px(512,650,478),'spine03____head':px(512,520,470),'spine01____head':px(512,330,462),'neck01____head':px(512,238,466),'head____head':px(512,152,494)})
GIRTH=dict(arm=1.02,leg=0.95,hand=0.93,foot=0.95,torso=0.99,head=0.985)
def frame(a,b,a2,b2,k):
    """Carries a->b onto a2->b2, stretched along it and scaled by k across."""
    u=b-a; l=np.linalg.norm(u); u/=l; R=rot(b-a,b2-a2); s=np.linalg.norm(b2-a2)/l; X=np.eye(4); X[:3,:3]=R@(k*np.eye(3)+(s-k)*np.outer(u,u)); X[:3,3]=a2-X[:3,:3]@a; return X
def twist(p,d,deg):
    d=d/np.linalg.norm(d); a=np.radians(deg); K=np.array([[0,-d[2],d[1]],[d[2],0,-d[0]],[-d[1],d[0],0]]); X=np.eye(4); X[:3,:3]=np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K; X[:3,3]=p-X[:3,:3]@p; return X
def at(k): return AT[k+'____head']
LIMB={}
for q in 'LR':
    x=1 if q=='L' else -1
    for b_ in ('upperarm01.','upperarm02.'): LIMB[b_+q]=frame(J['upperarm01.%s____head'%q],J['lowerarm01.%s____head'%q],at('upperarm01.'+q),at('lowerarm01.'+q),GIRTH['arm'])
    for b_ in ('lowerarm01.','lowerarm02.'): LIMB[b_+q]=frame(J['lowerarm01.%s____head'%q],J['wrist.%s____head'%q],at('lowerarm01.'+q),at('wrist.'+q),GIRTH['arm'])
    h=J['wrist.%s____head'%q]; e=J['finger3-1.%s____head'%q]; d=np.array([x*0.034,-0.088,0.012]); d*=np.linalg.norm(e-h)*GIRTH['hand']/np.linalg.norm(d); LIMB['wrist.'+q]=twist(at('wrist.'+q),d,x*-38)@frame(h,e,at('wrist.'+q),at('wrist.'+q)+d,GIRTH['hand'])
    for b_ in ('upperleg01.','upperleg02.'): LIMB[b_+q]=frame(J['upperleg01.%s____head'%q],J['lowerleg01.%s____head'%q],at('upperleg01.'+q),at('lowerleg01.'+q),GIRTH['leg'])
    for b_ in ('lowerleg01.','lowerleg02.'): LIMB[b_+q]=frame(J['lowerleg01.%s____head'%q],J['foot.%s____head'%q],at('lowerleg01.'+q),at('foot.'+q),GIRTH['leg'])
    X=np.eye(4); a=np.radians(x*8); c=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]])*GIRTH['foot']; X[:3,:3]=c; X[:3,3]=at('foot.'+q)-c@J['foot.%s____head'%q]; LIMB['foot.'+q]=X
    # shoulder blade and collar bone carry the shoulder
    LIMB['clavicle.'+q]=frame(J['clavicle.%s____head'%q],J['upperarm01.%s____head'%q],J['clavicle.%s____head'%q]*0.95+(at('spine01')-J['spine01____head']*0.95),at('upperarm01.'+q),GIRTH['torso']); LIMB['shoulder01.'+q]=LIMB['clavicle.'+q]
def seg(a,b,k): return frame(J[a+'____head'],J[b+'____head'],at(a),at(b),k)
for n in ('root','spine05','spine04','pelvis.L','pelvis.R'): LIMB[n]=seg('root','spine03',GIRTH['torso'])
for n in ('spine03','spine02'): LIMB[n]=seg('spine03','spine01',GIRTH['torso'])
LIMB['spine01']=seg('spine01','neck01',GIRTH['torso'])
for n in ('neck01','neck02','neck03'): LIMB[n]=seg('neck01','head',0.97)
X=np.eye(4); X[:3,:3]*=GIRTH['head']; X[:3,3]=at('head')-GIRTH['head']*J['head____head']; LIMB['head']=X
M={}
for n in order: M[n]=LIMB[n] if n in LIMB else M[par[n]]
MM=np.stack([M[n] for n in names]); Q=np.einsum('vb,bij->vij',W,MM); VP=np.einsum('vij,vj->vi',Q,np.c_[V,np.ones(len(V))])[:,:3]
JP={k:VP[v].mean(0) for k,v in S['joints'].items()}
if __name__=='__main__':
    np.savez('body.npz',V=VP,T=T,F=F,FT=FT,G=G,W=W,names=np.array(names),J=np.array([JP[S['bones'][n]['head']] for n in names]),Jt=np.array([JP[S['bones'][n]['tail']] for n in names]))
    for n in ['head','neck01','upperarm01.L','lowerarm01.L','wrist.L','finger3-3.L','upperleg01.L','lowerleg01.L','foot.L','toe1-1.L']: p=JP[S['bones'][n]['head']]; print(n,p.round(3),'px',(512+p[0]*800).round(),(1500-p[1]*800).round())
    print('height',VP[b,1].max())
    from raster import view; from PIL import Image
    keep=np.isin(G,['body','helper-l-eye','helper-r-eye']); f=F[keep]; t=np.r_[f[:,[0,1,2]],f[:,[0,2,3]]]
    fr=np.array(Image.open('ref/front.png').convert('RGB')); sd=np.array(Image.open('ref/side.png').convert('RGB'))
    a=view(VP,t); q=view(VP,t,turn=-90,cx=490); mix=lambda x,y:np.where((x==np.array([205,208,218])).all(-1,keepdims=True),y,(x*0.55+y*0.45)).astype(np.uint8)
    Image.fromarray(np.hstack([a,mix(a,fr),mix(q,sd),q])).resize((1800,675)).save('o.png')
