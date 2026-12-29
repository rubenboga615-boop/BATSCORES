"""His hair: a dark cap, then locks laid one over the other from the crown. Made in the drawing of the head."""
from base import *
from corps import crane
from habits import CHAINES, spline
FOND, SOMBRE, CLAIR, ECLAT = C('352f60'), C('221d43'), C('4c4488'), C('857dcb'); CO = v3(0, 1.532, -.010)
def image():
    """eight strips side by side: across a lock, from root to tip"""
    rng = np.random.default_rng(5); w, h, n = 64, 512, 8; out = []
    for k in range(n):
        u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); c = np.broadcast_to(FOND, (h, w, 3)).copy(); c = np.where((v < .10 + .05 * np.sin(u * 9 + k))[..., None], mix(SOMBRE, FOND, .35), c)
        for _ in range(3): a, b, m = rng.uniform(.12, .88), rng.uniform(-.12, .12), rng.uniform(.25, .6); q = np.abs(u - a - b * v) < .035 * step(m - .3, m, v) * (1 - .5 * v); c = np.where(q[..., None], SOMBRE, c)
        a = rng.uniform(.2, .7); c = np.where((np.abs(u - a - .1 * np.sin(v * 5)) < .10 * step(.35, .7, v) * step(1.02, .8, v))[..., None], CLAIR, c)
        if k < 5: top = .27 + .03 * np.abs(((u * 2.5 + k * .3) % 1) - .5) * 2; bot = .37 + .10 * np.abs(((u * 2 + k * .37) % 1) - .5) * 2; m = (v > top) & (v < bot) & (u > .10) & (u < .90); c = np.where(m[..., None], CLAIR * 1.12, c); c = np.where((m & (v > top + .02) & (v < bot - .035))[..., None], ECLAT * .92, c)
        c = np.where((np.minimum(u, 1 - u) < .045)[..., None], SOMBRE, c); out.append(c)
    return np.concatenate(out, 1)
def surf(a, phi, off):
    """a place `off` outside the skull: a 0 in front and toward his left, phi from the top down"""
    a, phi, off = np.broadcast_arrays(np.asarray(a, float), np.asarray(phi, float), np.asarray(off, float)); d = np.stack([np.sin(phi) * np.sin(a), np.cos(phi), np.sin(phi) * np.cos(a)], -1); r = np.where(d[..., 2] > 0, .090, .080); q = 1 / np.sqrt((d[..., 0] / .072) ** 2 + (d[..., 1] / .089) ** 2 + (d[..., 2] / r) ** 2); return CO + d * (q + off)[..., None]
SEC = np.array([(-1, 0), (-.55, .62), (0, .92), (.55, .62), (1, 0), (0, -.30)])
def meche(P, w, ep, k, W=None, n=11, forme=None, twist=0.):
    """one lock along P, w wide; ep thick"""
    L = spline(P, n); t = np.linspace(0, 1, n); T = unit(np.gradient(L, axis=0)); out = unit(L - CO); out = unit(out - (out * T).sum(1)[:, None] * T); B = np.cross(T, out); c, s = np.cos(twist * t)[:, None], np.sin(twist * t)[:, None]; out, B = out * c + B * s, B * c - out * s
    f = np.interp(t, [0, .12, .35, .65, .86, 1], [.45, .80, 1, .86, .44, .02]) if forme is None else np.interp(t, *forme); V = np.concatenate([L[i] + (SEC[:, :1] * w / 2 * B[i] + SEC[:, 1:] * ep * out[i]) * f[i] for i in range(n)]); F = []; m = len(SEC)
    for i in range(n - 1):
        for j in range(m): a, b = i * m + j, i * m + (j + 1) % m; F += [(a, b, a + m), (b, b + m, a + m)]
    F += [(0, j + 1, j) for j in range(1, m - 1)]; F = np.array(F); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); c_ = np.repeat(L, m, 0)[F].mean(1); F = F[:, ::-1] if (g * (V[F].mean(1) - c_)).sum() < 0 else F
    U = np.array([.02, .22, .5, .78, .98, .5]); uv = np.stack([(k % 8 + np.tile(U, n)) / 8, np.repeat(np.clip(t, .004, .996), m)], 1); return V, F, uv, np.repeat(t, m)
def r3(x, y, lift):
    """a dot of the enlarged portrait, laid `lift` before his face"""
    X, Y = (x - 654) * .000235, 1.489 + (752 - y) * .000235; yy = min(Y, 1.60); z = root(crane, np.array([[X * min(1, .060 / max(abs(X), 1e-6)), yy, 0.]]), v3(0, 0, 1), .13, 90)[0]; return v3(X, Y, max(z, .0) + lift - .005 * (lift > .012))
def pieces():
    rng = np.random.default_rng(11); V, F, UV, N, WW = [], [], [], [], {}; n0 = 0; NN = 0
    def pose(m, chain=None, soft=1.):
        nonlocal n0
        v, f, uv, t = m; V.append(tete(v)); F.append(f + n0); UV.append(uv); g = normals(v, f); N.append(unit(g + 1.1 * unit(v - CO))); n0 += len(v); Wl.append((chain, t))
    Wl = []; cr = surf(np.pi, .16, .030)
    # -- by hand: what frames his face (places on the portrait, how far in front, width, thickness, picture)
    A = [([(742, 95, -.030), (700, 190, .012), (640, 330, .024), (606, 520, .024), (618, 690, .020), (722, 836, .014)], .040, .010, 0, 'frange1'), ([(738, 90, -.030), (640, 180, .010), (560, 340, .023), (520, 540, .023), (540, 700, .018), (580, 852, .010)], .038, .010, 1, 'frange1'), ([(735, 90, -.032), (560, 180, .004), (450, 340, .018), (396, 560, .020), (404, 740, .017), (476, 888, .010)], .040, .010, 2, 'frange2'),
         ([(735, 88, -.034), (500, 170, -.004), (360, 320, .010), (300, 540, .012), (316, 740, .010), (398, 905, .006)], .042, .011, 3, 'frange2'), ([(746, 95, -.030), (800, 220, .013), (842, 380, .023), (852, 530, .021), (828, 668, .015)], .026, .008, 4, 'frange3'), ([(748, 92, -.030), (850, 200, .010), (920, 380, .021), (945, 580, .020), (925, 740, .015), (858, 862, .008)], .042, .010, 0, 'frange3'),
         ([(748, 90, -.032), (900, 190, .000), (985, 360, .012), (1015, 560, .012), (1008, 730, .008), (984, 846, .003)], .038, .010, 1, 'frange3'), ([(640, 300, .020), (560, 420, .032), (480, 520, .033), (380, 575, .028), (245, 574, .020)], .020, .006, 2, 'frange2'), ([(700, 250, .020), (660, 430, .034), (610, 560, .033), (556, 640, .030)], .015, .005, 5, 'frange1'), ([(760, 220, .018), (775, 330, .027), (778, 420, .022), (772, 496, .012)], .018, .006, 6, None)]
    for P, w, e, k, c in A: pose(meche([r3(*p) for p in P], w, e, k, n=12), c)
    # -- rows round the sides and the back: direction, how far down the tip, how far it stands off
    def rang(angs, top, end, offs, flick, w, ep, ks, chain, lift=.0, jit=1.):
        for i, a in enumerate(angs):
            a = np.radians(a + rng.uniform(-5, 5) * jit); e = end + rng.uniform(-.07, .07) * jit; t = np.array([0, .25, .5, .74, .90, 1.]); ph = top + (e - top) * t; aa = a + np.sign(np.sin(a) + 1e-3) * -.16 * t ** 2 * 0 + rng.uniform(-.10, .10) * t; o = np.interp(t, [0, .25, .5, .74, 1], offs); P = surf(aa, ph, o); out = surf(aa[-1:], np.array([np.pi / 2]), np.array([0.]))[0] - CO; out = unit(out); g = flick * rng.uniform(.75, 1.25); P[-1] += out * g + v3(0, .010, 0) * (g / .03); P[-2] += out * g * .30; pose(meche(P, w * rng.uniform(.88, 1.15), ep, ks[i % len(ks)], n=11, twist=rng.uniform(-.25, .25)), chain(a))
    cote_ = lambda a: 'cote_l' if np.sin(a) > .5 else ('cote_r' if np.sin(a) < -.5 else 'nuque')
    rang([118, 140, 160, 180, 200, 220, 242], 1.25, 2.62, [.006, .010, .012, .011, .010], .006, .032, .008, [5, 6, 7], cote_)                     # nape
    rang([112, 135, 158, 181, 204, 227, 250], .90, 2.30, [.008, .015, .018, .017, .014], .010, .038, .009, [6, 7, 5], cote_)
    rang([58, 74, -58, -74], .60, 2.06, [.012, .019, .017, .013, .009], .003, .030, .009, [5, 7, 6], cote_, jit=.4)                         # before his ears
    rang([90, 270], .70, 1.92, [.014, .022, .024, .022, .020], .014, .036, .010, [6, 7], cote_, jit=.4)
    rang([104, 126, 150, 172, 196, 218, 242, 258], .42, 1.98, [.018, .027, .029, .027, .025], .026, .052, .011, [5, 7, 6], cote_, jit=1.3)
    rang([70, 92, 118, 146, 170, 196, 222, 246, 270, 290], .22, 1.62, [.024, .034, .037, .036, .036], .032, .054, .012, [0, 3, 1, 4, 2], cote_, jit=1.4)
    rang([56, 86, 116, 148, 182, 214, 246, 276, 304], .12, 1.20, [.030, .038, .042, .043, .045], .030, .054, .012, [2, 1, 4, 0, 3], cote_, jit=1.4)
    rang([108, 160, 212, 258], .06, .84, [.034, .043, .048, .050, .052], .022, .046, .011, [1, 0, 3], lambda a: None, jit=1.2)
    for a, l, h in ((-40, .050, .030), (35, .046, .020), (-150, .040, .020)):   # what stands up at the crown
        d = v3(np.sin(np.radians(a)), 0, np.cos(np.radians(a))); O = surf(np.pi, .20, .030); pose(meche([O, O + v3(0, h * .8, 0) + d * l * .3, O + v3(0, h, 0) + d * l * .75, O + v3(0, h * .55, 0) + d * l * 1.25], .012, .004, 5, n=8), None)
    # -- the cap
    cv, cf, cn = solide(lambda X, Y, Z: np.maximum(crane(X, Y, Z) - np.interp(Y, [1.44, 1.50, 1.56], [.004, .007, .012]), np.maximum(1.440 + .10 * np.clip(Z + .035, 0, .02) / .02 * .38 + .092 * step(.0, .05, Z) - Y, -1)), (-.10, 1.42, -.115), (.10, 1.65, .115), .004, 900, .5); V.append(tete(cv)); F.append(cf + n0); N.append(cn); UV.append(np.c_[np.full(len(cv), 6.5 / 8), np.full(len(cv), .02)]); Wl.append((None, np.zeros(len(cv))))
    V_ = np.concatenate(V); names = {c for c, _ in Wl if c}; W = {'Head': np.zeros(len(V_))}; k = 0
    for c in sorted(names):
        pts = [np.concatenate([V_[a:b][t > .5] for (q, t), a, b in _tr(Wl) if q == c]).mean(0)]; tops = np.concatenate([V_[a:b][(t > .26) & (t < .38)] for (q, t), a, b in _tr(Wl) if q == c]).mean(0); tip = np.concatenate([V_[a:b][t > .9] for (q, t), a, b in _tr(Wl) if q == c]).mean(0); CHAINES['meche_' + c] = ('Head', [tops, pts[0], tip])
    for (c, t), a, b in _tr(Wl):
        s = np.zeros(len(V_)); z = np.zeros(len(V_)); q = np.zeros(len(V_)); s[a:b] = 1
        if c: q[a:b] = .85 * step(.30, .72, t); z[a:b] = step(.70, 1., t) * .6; add(W, f'meche_{c}_0', q * (1 - z)); add(W, f'meche_{c}_1', q * z)
        add(W, 'Head', s - q)
    p = Piece('cheveux', V_, np.concatenate(F), None, image=image(), uv=np.concatenate(UV), N=np.concatenate(N)); p.poids = W; return [p]
def _tr(Wl):
    k = 0
    for q in Wl: yield q, k, k + len(q[1]); k += len(q[1])
