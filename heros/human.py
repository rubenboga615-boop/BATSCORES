"""The CC0 MakeHuman base: shape, skeleton, pose."""
import numpy as np, json, os
D='mh/src/makehuman/data/'
def load(path='mh/base.obj'):
    V=[];T=[];F=[];FT=[];G=[];g=''
    for l in open(path):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': T.append([float(x) for x in s[1:3]])
        elif s[0] in('g','o'): g=s[1] if len(s)>1 else ''
        elif s[0]=='f':
            q=[x.split('/') for x in s[1:]]; a=[int(x[0])-1 for x in q]; b=[int(x[1])-1 for x in q]
            if len(a)==3: a.append(a[0]); b.append(b[0])
            F.append(a);FT.append(b);G.append(g)
    return np.array(V),np.array(T),np.array(F),np.array(FT),np.array(G)
def target(V,name,k):
    if abs(k)<1e-6: return
    p=D+'targets/'+name+'.target'
    a=np.array([[float(x) for x in l.split()[:4]] for l in open(p) if l.strip() and l[0]!='#']).reshape(-1,4); V[a[:,0].astype(int)]+=a[:,1:4]*k
S=json.load(open('mh/default.mhskel')); WJ=json.load(open('mh/default_weights.mhw'))['weights']
def joints(V): return {k:V[v].mean(0) for k,v in S['joints'].items()}
def bone(J,b,end='head'): return J[S['bones'][b][end]]
