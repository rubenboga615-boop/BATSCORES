"""Gathers every piece, makes it light, unwraps it. Writes parts.npz."""
import numpy as np, fast_simplification as fs, xatlas, sys
from scipy.spatial import cKDTree
from concurrent.futures import ProcessPoolExecutor
from raster import normals
from shell import shell
d=np.load('body2.npz'); BV=d['V'];F=d['F'];G=d['G']
def sub(V,T): u=np.unique(T); r=np.full(len(V),-1); r[u]=np.arange(len(u)); return V[u],r[T],u
def light(v,f,n):
    N=normals(v,f); p,q=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=n,agg=4); p=p.astype(float); d_,i=cKDTree(v).query(p,k=3); w=1/(d_+1e-5); M=(N[i]*w[:,:,None]).sum(1); M/=np.linalg.norm(M,axis=1,keepdims=True)+1e-9
    g=normals(p,q); bad=(M*g).sum(1)<0.2; M[bad]=g[bad]; return p,q,M
def skin():
    k=np.isin(G,['body','helper-l-eye','helper-r-eye']); a=F[k]; T=np.r_[a[:,[0,1,2]],a[:,[0,2,3]]]; N=normals(BV,T); X=np.abs(BV[:,0]); Y=BV[:,1]
    # what clothes hide goes; some is left under each edge
    from pants import S
    px=512-X*S; py=1500-Y*S; A=np.array([276,408.]);C=np.array([362,434.]); n=np.array([-(C-A)[1],(C-A)[0]])/np.hypot(*(C-A)); hem=((px-A[0])*n[0]+(py-A[1])*n[1])/S
    trunk=px>np.interp(py,[380,440,480,520,700],[368,362,357,350,340]); t_=np.clip((BV[:,2]+0.055)/0.06,0,1); neck=(1500-(206+t_*(4+53*np.sqrt(np.clip(1-(X/0.0865)**2,0,1)))))/S
    hide=(Y<neck-0.022)&(trunk|(hem<-0.030)); hide|=((Y<1.0)&(X<0.26))|(Y<0.5)
    J=dict(zip(d['names'],d['J']));JT=dict(zip(d['names'],d['Jt']))
    for q in 'LR':
        w=J['wrist.'+q]; fa=w-J['lowerarm01.'+q]; fa/=np.linalg.norm(fa); far=((BV-w)@fa>-0.012)&(np.linalg.norm(BV-w,axis=1)<0.26); keep=np.zeros(len(BV),bool)
        for i in range(1,6): a_=J[f'finger{i}-2.{q}'];e=JT[f'finger{i}-2.{q}'];t=e-a_;l=np.linalg.norm(t);t/=l;c=a_+t*l*(0.05 if i>1 else 0.1);o=JT[f'finger{i}-3.{q}']+t*0.03; al=(BV-c)@t; r=np.linalg.norm(BV-c-np.outer(np.clip(((BV-c)@(o-c))/((o-c)@(o-c)),0,1),o-c),axis=1); keep|=(al>0)&(r<(0.0125 if i>1 else 0.019))
        hide|=far&~keep
    T=T[~hide[T].all(1)]; v,f,u=sub(BV,T); return v,f,N[u]
def unwrap(a):
    name,v,f,n,k=a; at=xatlas.Atlas(); at.add_mesh((v*k).astype(np.float32),f.astype(np.uint32),n.astype(np.float32)); c=xatlas.ChartOptions(); c.max_iterations=2; c.normal_deviation_weight=1.2; c.max_cost=4; p=xatlas.PackOptions(); p.create_image=False; p.padding=0; at.generate(c,p); m,ix,uv=at[0]; return name,m,ix,uv*np.array([at.width,at.height])/at.texels_per_unit
P={}
def load():
    s=np.load('shirt.npz');p=np.load('pants.npz');o=np.load('shoes.npz'); g=lambda z,n:(z[n+'_v'],z[n+'_f'])
    L=dict(shirt=(*g(s,'shirt'),9000,1),cloth=(*g(p,'cloth'),13000,1),bits=(*g(p,'bits'),12000,1),pad=(*g(p,'pad'),7000,1),belt=(*g(p,'belt'),6000,1),buckle=(*g(p,'buckle'),1200,1.3),gloves=(*g(s,'gloves'),15000,1.3),upper=(*g(o,'upper'),13000,1.7),laces=(*g(o,'laces'),5000,1.0),mid=(*g(o,'mid'),6000,1.2),tread=(*g(o,'tread'),7000,0.8))
    J=[]
    for n,(v,f,c,k) in L.items():
        if np.einsum('ij,ij->',v[f[:,0]],np.cross(v[f[:,1]],v[f[:,2]]))<0: f=f[:,::-1]
        p_,q,m=light(v,f,c); J.append((n,p_,q,m,k))
    v,f,n=skin(); face=v[f].mean(1); hd=(face[:,1]>1.50); 
    for nm,k,s_ in (('head',hd,3.0),('arms',~hd,1.0)): a,b,u=sub(v,f[k]); J.append((nm,a,b,n[u],s_))
    v,f=shell(); J.append(('hair',v,f,normals(v,f),3.0)); return J
if __name__=='__main__':
    J=load(); R={}
    with ProcessPoolExecutor(4) as ex:
        for n,m,ix,uv in ex.map(unwrap,sorted(J,key=lambda j:-len(j[2]))):
            v,f,N=[(j[1],j[2],j[3]) for j in J if j[0]==n][0]; R[n+'_v']=v[m];R[n+'_f']=ix.astype(np.int64);R[n+'_n']=N[m];R[n+'_uv']=uv; print(n,len(ix),len(m),uv.max(0).round(2))
    np.savez('parts.npz',**R)
