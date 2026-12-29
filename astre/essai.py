import sys; from voir import *; import corps, habits, cheveux
f=sys.argv[1]; V,F,N=corps.visage(); H=Piece('visage',tete(V),F,None,peint=lambda P,n:np.broadcast_to(PEAU,P.shape).copy(),N=N)
T=[H]+cheveux.pieces()+habits.boucles()
for p in T: p.V=(p.V-J['Head'])*TETE+J['Head']
P=corps.pieces()+habits.pieces()+T; print(sum(len(p.F) for p in P)); print({p.nom:len(p.F) for p in P})
from concurrent.futures import ProcessPoolExecutor as X
R=lambda L:list(X(4).map(_r,L))
def _r(q): return rendre(P,**q)
planche(R([dict(turn=a) for a in (0,60,180)]),f+'0.png'); planche(R([dict(turn=a,W=560,H=700,k=1500,mid=(0,1.66,0)) for a in (0,40,90,180)]),f+'1.png')
