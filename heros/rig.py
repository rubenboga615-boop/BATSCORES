"""Bones, weights and moves; writes the GLB. The bones are named and turned as Suzu's, so her clips fit as they are."""
import numpy as np, json, struct, cv2, sys
from scipy.spatial.transform import Rotation as R
from scipy.spatial import cKDTree
SRC='../web/out/suzu.bin'; b=open(SRC,'rb').read(); n=struct.unpack('<I',b[:4])[0]; H=json.loads(b[8:8+n]); BASE=8+n
def arr(t): k,at,ln=t; ty=dict(Float32Array='<f4',Int16Array='<i2',Uint16Array='<u2',Uint8Array='u1',Uint32Array='<u4')[k]; return np.frombuffer(b,ty,ln,BASE+at)
SB=H['bones']; SW=[]
for x in SB:
    r=R.from_quat(x['q']);p=np.array(x['p'],float)
    if x['up']>=0: P,Q=SW[x['up']]; SW.append((P+Q.apply(p),Q*r))
    else: SW.append((p,r))
SI={x['name']:i for i,x in enumerate(SB)}
d=np.load('body2.npz'); MH=[str(s) for s in d['names']]; J=dict(zip(MH,d['J'])); JT=dict(zip(MH,d['Jt']))
# --- which of MakeHuman's bones go to which of ours, and where ours stand
B=[('root',None,np.zeros(3)),('pelvis','root',J['root']*0+[0,(J['upperleg01.L'][1]+0.02),J['upperleg01.L'][2]]),('spine_01','pelvis',J['spine04']),('spine_02','spine_01',J['spine03']),('spine_03','spine_02',J['spine02']),('neck_01','spine_03',J['neck01']),('Head','neck_01',J['head'])]
MAP={'root':'pelvis','spine05':'pelvis','spine04':'spine_01','spine03':'spine_02','spine02':'spine_03','spine01':'spine_03','neck01':'neck_01','neck02':'neck_01','neck03':'neck_01'}
F5={1:'thumb',2:'index',3:'middle',4:'ring',5:'pinky'}
for q,s in (('L','l'),('R','r')):
    g=lambda *a:[MAP.__setitem__(x+'.'+q,a[0]+'_'+s) for x in a[1:]]
    B+=[('clavicle_'+s,'spine_03',J['clavicle.'+q]),('upperarm_'+s,'clavicle_'+s,J['upperarm01.'+q]),('lowerarm_'+s,'upperarm_'+s,J['lowerarm01.'+q]),('hand_'+s,'lowerarm_'+s,J['wrist.'+q])]
    g('clavicle','clavicle','shoulder01');g('upperarm','upperarm01','upperarm02');g('lowerarm','lowerarm01','lowerarm02');g('hand','wrist','metacarpal1','metacarpal2','metacarpal3','metacarpal4'); MAP['breast.'+q]='spine_03';MAP['pelvis.'+q]='pelvis'
    for i,nm in F5.items():
        for k in (1,2,3): B.append((f'{nm}_0{k}_{s}','hand_'+s if k==1 else f'{nm}_0{k-1}_{s}',J[f'finger{i}-{k}.{q}'])); MAP[f'finger{i}-{k}.{q}']=f'{nm}_0{k}_{s}'
    ball=(J['toe2-1.'+q]+J['toe3-1.'+q])/2; ball[1]=0.035; B+=[('thigh_'+s,'pelvis',J['upperleg01.'+q]),('calf_'+s,'thigh_'+s,J['lowerleg01.'+q]),('foot_'+s,'calf_'+s,J['foot.'+q]),('ball_'+s,'foot_'+s,ball)]
    g('thigh','upperleg01','upperleg02');g('calf','lowerleg01','lowerleg02');g('foot','foot')
    for m in MH:
        if m.startswith('toe') and m.endswith('.'+q): MAP[m]='ball_'+s
for m in MH: MAP.setdefault(m,'pelvis' if m=='special01' else 'Head')
NAME=[x[0] for x in B]; ID={n:i for i,n in enumerate(NAME)}; UP=[ID[x[1]] if x[1] else -1 for x in B]; POS=np.array([x[2] for x in B],float)
# --- how our bones are turned at rest: hers, brought back along the shortest way to where his limbs point
def short(a,c): a=a/np.linalg.norm(a);c=c/np.linalg.norm(c);v=np.cross(a,c);s=np.linalg.norm(v); return R.identity() if s<1e-8 else R.from_rotvec(v/s*np.arctan2(s,a@c))
def fr(u,v): u=u/np.linalg.norm(u);w=np.cross(u,v);w/=np.linalg.norm(w); return R.from_matrix(np.stack([u,np.cross(w,u),w],1))
sp=lambda n:SW[SI[n]][0]; hp=lambda n:POS[ID[n]]; C={}
for s,q in (('l','L'),('r','R')):
    for a,e in (('upperarm','lowerarm'),('lowerarm','hand'),('thigh','calf'),('calf','foot')): C[a+'_'+s]=short(hp(e+'_'+s)-hp(a+'_'+s),sp(e+'_'+s)-sp(a+'_'+s))
    hand=fr(sp('middle_01_'+s)-sp('hand_'+s),sp('index_01_'+s)-sp('pinky_01_'+s))*fr(hp('middle_01_'+s)-hp('hand_'+s),hp('index_01_'+s)-hp('pinky_01_'+s)).inv(); C['hand_'+s]=hand
    ax=sp('hand_'+s)-sp('lowerarm_'+s); ax/=np.linalg.norm(ax); r=(hand*C['lowerarm_'+s].inv()).as_quat(); tw=2*np.arctan2(r[:3]@ax,r[3]); tw=(tw+np.pi)%(2*np.pi)-np.pi; C['lowerarm_'+s]=R.from_rotvec(ax*tw*0.45)*C['lowerarm_'+s]; print('wrist turned by',round(np.degrees(tw)))
    for i,nm in F5.items():
        for k in (1,2,3):
            a=hp(f'{nm}_0{k}_{s}'); e=hp(f'{nm}_0{k+1}_{s}') if k<3 else JT[f'finger{i}-3.{q}']; f=f'{nm}_0{k+1}_{s}' if k<3 else f'{nm}_04_leaf_{s}'; v=hand.apply(e-a); C[f'{nm}_0{k}_{s}']=short(v,sp(f)-sp(f'{nm}_0{k}_{s}'))*hand
    v=hp('ball_'+s)-hp('foot_'+s); t=sp('ball_'+s)-sp('foot_'+s); yaw=R.from_rotvec([0,np.arctan2(t[0],t[2])-np.arctan2(v[0],v[2]),0]); C['foot_'+s]=C['ball_'+s]=yaw
ROT=[C.get(n,R.identity()).inv()*SW[SI[n]][1] for n in NAME]
# --- weights
A=np.zeros((len(d['V']),len(NAME)))
for j,m in enumerate(MH): A[:,ID[MAP[m]]]+=d['W'][:,j]
A/=A.sum(1,keepdims=True)+1e-12; BV=d['V']; body=np.unique(d['F'][d['G']=='body']); body=body[A[body].sum(1)>0.5]; body=body[np.abs(BV[body]-0).sum(1)>0]
def near(p,k,soft): 
    o=np.zeros((len(p),len(NAME)))
    for sd in (1,-1):
        m=(p[:,0]*sd>=0); src=body[BV[body,0]*sd>-0.004]; dd,i=cKDTree(BV[src]).query(p[m],k=k); w=1/(dd**2+soft**2); o[m]=(A[src][i]*w[:,:,None]).sum(1)/w.sum(1)[:,None]
    return o
def smooth(v,f,w,it):
    _,inv=np.unique(np.round(v*1e5).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); m=inv.max()+1; import scipy.sparse as S; q=inv[f]; e=np.r_[q[:,:2],q[:,1:],q[:,[2,0]]]; M=S.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(m,m)).tocsr(); M.data[:]=1; D=np.maximum(np.asarray(M.sum(1)),1); cnt=np.bincount(inv); x=np.stack([np.bincount(inv,w[:,j]) for j in range(w.shape[1])],1)/cnt[:,None]
    for _ in range(it): x=0.5*x+0.5*(M@x)/D
    return x[inv]
def one(p,**k):
    o=np.zeros((len(p),len(NAME)))
    for n,w in k.items(): o[:,ID[n]]=w
    return o
def weigh(n,v,f):
    if n in('hair','locks'): return one(v,Head=1)
    if n in('belt','buckle'): return one(v,pelvis=1)
    if n in('head','arms'): return near(v,2,1e-4)
    if n=='gloves': return smooth(v,f,near(v,6,0.003),2)
    if n=='shirt': return smooth(v,f,near(v,16,0.012),6)
    w=np.zeros((len(v),len(NAME)))
    for s,sg in (('l',1),('r',-1)):
        m=(v[:,0]*sg>0)
        if n=='pad':
            z=v[m]; k=near(z,16,0.012); r=one(z,**{'calf_'+s:0.55,'thigh_'+s:0.45}); front=np.clip((z[:,2]-hp('calf_'+s)[2]-0.0)/0.03,0,1)[:,None]; w[m]=r*front+k*(1-front)
        if n in('upper','laces','mid','tread'):
            z=v[m]; g=(z-hp('foot_'+s)); a=np.radians(sg*10); fw=g@np.array([np.sin(a),0,np.cos(a)]); bl=hp('ball_'+s)-hp('foot_'+s); x=np.clip((fw-(bl@np.array([np.sin(a),0,np.cos(a)]))+0.018)/0.036,0,1); x=x*x*(3-2*x); c=np.clip((z[:,1]-0.125)/0.09,0,1)*0.55*(n!='mid'); w[m]=one(z,**{'ball_'+s:x*(1-c),'foot_'+s:(1-x)*(1-c),'calf_'+s:c})
    if n in('pad','upper','laces','mid','tread'): return w
    w=near(v,18 if n=='cloth' else 40,0.015 if n=='cloth' else 0.03); w=smooth(v,f,w,8 if n=='cloth' else 25)
    y=v[:,1]; k=np.clip((y-1.03)/0.05,0,1)[:,None]; w=w*(1-k)+one(v,pelvis=1)*k; return w
from show import SH,D
PARTS={s:[] for s in SH}
for s,ns in SH.items():
    for n in ns:
        v,f=D[n+'_v'],D[n+'_f']; w=weigh(n,v,f); i=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,i,1); ww[ww<0.004]=0; ww/=ww.sum(1,keepdims=True); PARTS[s].append((v,D[n+'_n'],D[n+'_uv'],f,i,ww,n))
# --- moves
def local(ts,ps):
    q=[None]*len(NAME);p=[None]*len(NAME)
    return q,p
LR=[(ROT[UP[i]].inv()*ROT[i] if UP[i]>=0 else ROT[i]) for i in range(len(NAME))]; LP=np.array([ROT[UP[i]].inv().apply(POS[i]-POS[UP[i]]) if UP[i]>=0 else POS[i] for i in range(len(NAME))])
leg=lambda f:np.linalg.norm(f('thigh_l')-f('calf_l'))+np.linalg.norm(f('calf_l')-f('foot_l')); k_=leg(hp)/leg(sp); print('legs, his to hers',round(k_,3)); PEL=SW[SI['pelvis']][0]
def world(rot,pos):
    """rot: name->(T,4) local; pos: (T,3) local of the pelvis"""
    T=len(pos); WR=[];WP=[]
    for i,n in enumerate(NAME):
        r=R.from_quat(rot[n]) if n in rot else R.from_quat(np.tile(LR[i].as_quat(),(T,1))); p=pos if n=='pelvis' else np.tile(LP[i],(T,1))
        if UP[i]<0: WR.append(r);WP.append(p)
        else: WP.append(WP[UP[i]]+WR[UP[i]].apply(p)); WR.append(WR[UP[i]]*r)
    return WR,WP
def pose(WR,WP,t,parts):
    M=np.zeros((len(NAME),3,4))
    for i in range(len(NAME)): r=(WR[i][t]*ROT[i].inv()).as_matrix(); M[i,:,:3]=r; M[i,:,3]=WP[i][t]-r@POS[i]
    out=[]
    for v,nn,uv,f,i,w,n in parts: m=(M[i]*w[:,:,None,None]).sum(1); out.append((np.einsum('nij,nj->ni',m[:,:,:3],v)+m[:,:,3],np.einsum('nij,nj->ni',m[:,:,:3],nn)))
    return out
CLIPS=[]; soles=[p for p in PARTS['gear'] if p[6]=='tread']
for c in H['clips']:
    tr={t['name']:t for t in c['tracks']}; times=None; rot={}
    def val(t): v=arr(t['values']); return v.astype(float)/32767 if v.dtype==np.dtype('<i2') else v.astype(float)
    for n in NAME:
        t=tr.get(n+'.quaternion')
        if t: q=val(t).reshape(-1,4); rot[n]=q/np.linalg.norm(q,axis=1,keepdims=True); times=arr(t['times']).astype(float)
    P=val(tr['pelvis.position']).reshape(-1,3); T=len(times); rootR=ROT[0]; rest=np.array(SB[SI['pelvis']]['p']); pos=LP[1]+(P-rest)*k_
    # rotations of different length would be a surprise
    assert all(len(q)==T for q in rot.values()) and len(pos)==T
    WR,WP=world(rot,pos); low=np.array([pose(WR,WP,t,soles)[0][0][:,1].min() for t in range(T)]); from scipy.ndimage import gaussian_filter1d as gf
    # walking, one sole is always down; running, he leaves the ground, and only the frames near it are set right
    if c['name'].split('_')[0] in('Idle','Stroll','Walk'): off=-low
    else:
        mid=np.median(low[low<np.percentile(low,50)]); h=np.clip((low-mid)/0.05,0,1); off=-low*(1-h)-mid*h
    off=np.r_[gf(off[:-1],T*0.012,mode='wrap'),0]; off[-1]=off[0]; pos=pos+rootR.inv().apply(np.c_[0*off,off,0*off]); after=low+off; print(c['name'],T,'soles between',after.min().round(3),after.max().round(3)); CLIPS.append((c['name'].replace('_Loop',''),times,rot,pos))
if __name__=='__main__':
    out=bytearray(); BVs=[];AC=[]
    def put(a,ct,ty,target=None,mm=False):
        a=np.ascontiguousarray(a); raw=a.tobytes(); 
        while len(out)%4: out.append(0)
        v=dict(buffer=0,byteOffset=len(out),byteLength=len(raw)); 
        if target: v['target']=target
        out.extend(raw); BVs.append(v); x=dict(bufferView=len(BVs)-1,componentType=ct,count=len(a),type=ty)
        if mm: q=a.reshape(len(a),-1); x['min']=[float(z) for z in q.min(0)];x['max']=[float(z) for z in q.max(0)]
        AC.append(x); return len(AC)-1
    prim=[];mats=[];ims=[];tx=[]
    for s in SH:
        v=np.vstack([p[0] for p in PARTS[s]]).astype('<f4');nn=np.vstack([p[1] for p in PARTS[s]]);nn=(nn/np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)).astype('<f4');z=np.linalg.norm(nn,axis=1)<0.5;nn[z]=[0,1,0];uv=np.vstack([p[2] for p in PARTS[s]]).astype('<f4');o=np.cumsum([0]+[len(p[0]) for p in PARTS[s]]);f=np.vstack([p[3]+k for p,k in zip(PARTS[s],o)]).astype('<u4');jt=np.vstack([p[4] for p in PARTS[s]]).astype('u1');w=np.vstack([p[5] for p in PARTS[s]]).astype('<f4');w/=w.sum(1,keepdims=True);jt[w==0]=0
        a=v[f];g=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1)>1e-13;f=f[g]
        prim.append(dict(attributes=dict(POSITION=put(v,5126,'VEC3',34962,True),NORMAL=put(nn,5126,'VEC3',34962),TEXCOORD_0=put(uv,5126,'VEC2',34962),JOINTS_0=put(jt,5121,'VEC4',34962),WEIGHTS_0=put(w,5126,'VEC4',34962)),indices=put(f.ravel(),5125,'SCALAR',34963),material=len(mats)))
        im=cv2.imread(s+'.png',-1); al=im.shape[2]==4; ok,enc=cv2.imencode('.png' if al else '.jpg',im,[] if al else [cv2.IMWRITE_JPEG_QUALITY,91]); 
        while len(out)%4: out.append(0)
        BVs.append(dict(buffer=0,byteOffset=len(out),byteLength=len(enc))); out.extend(enc.tobytes()); ims.append(dict(bufferView=len(BVs)-1,mimeType='image/png' if al else 'image/jpeg',name=s)); tx.append(dict(source=len(ims)-1,sampler=0))
        m=dict(name=s,pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(tx)-1),metallicFactor=0,roughnessFactor=dict(gear=0.8,skin=0.62,hair=0.7,locks=0.7)[s])); 
        if al: m.update(alphaMode='MASK',alphaCutoff=0.5,doubleSided=True)
        mats.append(m); print(s,len(f),'triangles')
    nodes=[dict(name='Hero',children=[1,len(NAME)+1])]
    for i,n in enumerate(NAME):
        q=dict(name=n,translation=[float(x) for x in LP[i]],rotation=[float(x) for x in LR[i].as_quat()]); ch=[j+1 for j in range(len(NAME)) if UP[j]==i]
        if ch: q['children']=ch
        nodes.append(q)
    nodes.append(dict(name='HeroMesh',mesh=0,skin=0)); IB=[]
    for i in range(len(NAME)): m=np.eye(4);m[:3,:3]=ROT[i].as_matrix();m[:3,3]=POS[i];iv=np.linalg.inv(m);iv[3]=[0,0,0,1];IB.append(iv.T.ravel())
    ib=put(np.array(IB,'<f4'),5126,'MAT4'); an=[]
    for nm,t,rot,pos in CLIPS:
        ti=put(t.astype('<f4'),5126,'SCALAR',None,True); S=[];Ch=[]
        for n,q in rot.items():
            if np.abs(q-q[0]).max()<1e-5: q=q[:1]; tt=put(np.zeros(1,'<f4'),5126,'SCALAR',None,True)
            else: tt=ti
            S.append(dict(input=tt,output=put(q.astype('<f4'),5126,'VEC4'),interpolation='LINEAR'));Ch.append(dict(sampler=len(S)-1,target=dict(node=ID[n]+1,path='rotation')))
        S.append(dict(input=ti,output=put(pos.astype('<f4'),5126,'VEC3'),interpolation='LINEAR'));Ch.append(dict(sampler=len(S)-1,target=dict(node=ID['pelvis']+1,path='translation'))); an.append(dict(name=nm,samplers=S,channels=Ch))
    while len(out)%4: out.append(0)
    G=dict(asset=dict(version='2.0',generator='atelier de personnages'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,meshes=[dict(name='Hero',primitives=prim)],skins=[dict(joints=list(range(1,len(NAME)+1)),inverseBindMatrices=ib,skeleton=1)],materials=mats,textures=tx,images=ims,samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],animations=an,accessors=AC,bufferViews=BVs,buffers=[dict(byteLength=len(out))])
    j=json.dumps(G,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open('hero.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(out))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(out),b'BIN\0')+bytes(out)); print('hero.glb',round((28+len(j)+len(out))/1e6,1),'MB')
    # a sheet of moves
    import show; keep={k:v.copy() for k,v in D.items()}; rows=[]
    for c,angs in ((0,(0,-35,0,-90)),(2,(-60,-60,0,180)),(5,(-60,-60,0,180))):
        nm,t,rot,pos=CLIPS[c]; WR,WP=world(rot,pos); row=[]
        for i,a in enumerate(angs):
            fr_=int(len(t)*(i*0.25+0.05))
            for s in SH:
                for p,(v,nn) in zip(PARTS[s],pose(WR,WP,fr_,PARTS[s])): D[p[6]+'_v']=v;D[p[6]+'_n']=nn
            row.append(show.shot(a,400,250,790,500,820,aa=2))
        rows.append(np.hstack(row))
    cv2.imwrite('o.png',np.vstack(rows))
