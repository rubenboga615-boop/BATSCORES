"""Quick look at the pieces without any engine: every dot asks the paint of its piece. One hard shade and an ink line, like the game."""
from base import *
from raster import fill
def rendre(pieces, turn=0, W=700, H=1100, k=560, mid=(0, .93, 0), up=0):
    a, e = np.radians(turn), np.radians(up); R = v3([1, 0, 0], [0, np.cos(e), -np.sin(e)], [0, np.sin(e), np.cos(e)]) @ v3([np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]); s = 2; W, H, k = W * s, H * s, k * s
    V = np.concatenate([p.V for p in pieces]); N = np.concatenate([p.N for p in pieces]); o = np.cumsum([0] + [len(p.V) for p in pieces]); F = np.concatenate([p.F + o[i] for i, p in enumerate(pieces)]); I = np.concatenate([np.full(len(p.F), i) for i, p in enumerate(pieces)]); fo = np.cumsum([0] + [len(p.F) for p in pieces])
    Q = (V - np.array(mid)) @ R.T; P = np.stack([W / 2 + Q[:, 0] * k, H / 2 - Q[:, 1] * k, Q[:, 2] * k], 1); g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 2]; keep = np.nonzero(g < 0)[0]
    Z, ID, B = fill(P, F[keep], W, H); m = ID >= 0; t = keep[ID[m]]; b = B[m][:, :, None]; pos = (V[F[t]] * b).sum(1); nor = unit((N[F[t]] * b).sum(1)); im = np.empty((H, W, 3)); im[:] = (150, 154, 172); col = np.zeros((len(t), 3)); pi = I[t]
    for i, p in enumerate(pieces):
        q = pi == i
        if not q.any(): continue
        if p.teinte is not None: col[q] = p.teinte[t[q] - fo[i]]
        elif p.image is not None: uv = (p.uv[p.F[t[q] - fo[i]]] * b[q]).sum(1); h, w = p.image.shape[:2]; col[q] = p.image[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
        else: col[q] = p.peint(pos[q], nor[q])
    n = nor @ R.T; L = unit(v3(-.45, .55, .7)); lit = step(.46, .52, (n @ L) * .5 + .5)[:, None]; im[m] = col * (lit + (1 - lit) * np.array([.60, .58, .74]))
    z = np.where(m, Z, -1e4); ink = np.zeros((H, W), bool)
    for ax in (0, 1):
        for d in (-1, 1, 2): ink |= (np.roll(z, d, ax) - z) > .010 * k
    im[ink & m] *= .15; im[ink & ~m] = (25, 22, 32); return cv2.resize(np.clip(im, 0, 255).astype(np.uint8), (W // s, H // s), interpolation=cv2.INTER_AREA)
def planche(ims, f): cv2.imwrite(f, cv2.cvtColor(np.concatenate(ims, 1), cv2.COLOR_RGB2BGR))
