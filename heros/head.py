"""Bends the head until its features stand where the close-up has them, and paints it from the close-ups. Writes head.npz."""
import numpy as np, cv2
from scipy.interpolate import RBFInterpolator
from raster import view, normals, fill
K=3049.; CX,CY=632.,399.; EY=1.7226
d=dict(np.load('body.npz')); V=d['V'].copy(); F=d['F']; G=d['G']
b=np.unique(F[G=='body']); head=V[:,1]>1.50
def P(x,y): return np.array([(x-CX)/K, EY-(y-CY)/K])
f=F[np.isin(G,['body','helper-l-eye','helper-r-eye'])]; tri=np.r_[f[:,[0,1,2]],f[:,[0,2,3]]]
def depth(q):
    """z of the front of the face at a place seen from the front"""
    m=b[(np.abs(V[b,0]-q[0])<0.008)&(np.abs(V[b,1]-q[1])<0.008)]; return V[m,2].max() if len(m) else 0.0
# (model x, y) -> (picture x, y), left half of the picture; dz in metres
L=[(501,408,490,403,0),(583,412,583,408,0),(545,394,536,385,0),(545,418,536,412,0),(545,370,540,350,0.001),(590,372,588,358,0.002),(632,400,632,396,0.0015),(583,522,580,525,0),(632,545,632,541,0.002),(632,515,632,508,0.004),(632,460,632,455,0.003),
   (561,610,552,605,0),(632,588,632,588,0),(632,609,632,604,0),(632,645,632,634,0),(600,590,604,586,0),(600,640,600,630,0),(632,735,632,742,0.001),(545,726,560,730,0),(500,695,500,682,0),(462,630,452,632,0),(450,590,437,590,0),(440,540,430,530,0),(540,470,540,470,0),(500,500,500,500,0),(632,250,632,250,0),(540,250,540,250,0),(450,200,452,200,0),(632,120,632,120,0)]
A=[];D=[]
for x,y,u,v,dz in L:
    p=P(x,y); q=P(u,v); z=depth(p)
    for s in ((1,-1) if x!=632 else (1,)):
        A.append([p[0]*s,p[1],z]); D.append([(q[0]-p[0])*s,q[1]-p[1],dz])
# ears, neck and skull
for s in (1,-1):
    for (x,y,z),(dx,dy,dz) in {(-0.086,1.717,-0.02):(-0.002,0.008,0),(-0.078,1.678,-0.02):(-0.001,0.003,0),(-0.0757,1.727,-0.02):(-0.002,0.005,0),(-0.056,1.60,-0.03):(-0.005,0,0),(-0.056,1.63,-0.03):(-0.005,0,0),(-0.07,1.76,-0.08):(0,0,0),(-0.06,1.70,-0.09):(0,0,0),(-0.05,1.62,-0.075):(-0.004,0,0),(-0.045,1.58,0.0):(-0.004,0,0),(-0.1,1.54,-0.05):(0,0,0),(-0.05,1.53,0.02):(0,0,0)}.items(): A.append([x*s,y,z]); D.append([dx*s,dy,dz])
A.append([0,1.82,-0.04]); D.append([0,0,0]); A.append([0,1.70,-0.115]); D.append([0,0,0])
r=RBFInterpolator(np.array(A),np.array(D),kernel='thin_plate_spline',smoothing=1e-6); w=np.clip((V[:,1]-1.50)/0.06,0,1)[:,None]; w=w*w*(3-2*w); V[head]+=r(V[head])*w[head]
# rest rings of the joints move along, so that the bones stay right
d['V']=V; np.savez('body2.npz',**d)
# --- pictures to check
if __name__=='__main__':
    im=view(V,tri,scale=K,cx=CX,cy=CY,W=1254,H=1000,mid=(0,EY,0)); r_=cv2.imread('ref/face.png')[:1000,:,::-1]
    m=(im!=np.array([205,208,218])).any(-1,keepdims=True); mix=np.where(m,(im*0.45+r_*0.55),r_).astype(np.uint8)
    cv2.imwrite('o.png',cv2.resize(np.hstack([mix,im]),None,fx=0.7,fy=0.7,interpolation=cv2.INTER_AREA)[:,:,::-1])
