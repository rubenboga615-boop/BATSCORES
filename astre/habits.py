"""Everything that is laid over him: collar, coat tails, belts, plates, gold, gems and tassels; and the small bones that let it swing."""
from base import *
from corps import manteau, pants, GROS, OUVRE_D, OUVRE_G
CHAINES = {}      # name -> (parent, [places])
LUM = unit(v3(-.45, .62, .62))
# ---------- sheets ----------
def nappe(nom, G, dehors, dedans, ep, os, N=None):
    """a sheet of cloth from a grid (nu, nv, 3), with a front, a lining and an edge; the two pictures lie side by side"""
    nu, nv = G.shape[:2]; du = np.gradient(G, axis=0); dv = np.gradient(G, axis=1); n = unit(np.cross(dv, du)) if N is None else N; idx = np.arange(nu * nv).reshape(nu, nv); q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4); T = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    a, b = G + n * ep / 2, G - n * ep / 2; g = np.cross(a.reshape(-1, 3)[T[:, 1]] - a.reshape(-1, 3)[T[:, 0]], a.reshape(-1, 3)[T[:, 2]] - a.reshape(-1, 3)[T[:, 0]]); T = T if (g * n.reshape(-1, 3)[T[:, 0]]).sum() > 0 else T[:, ::-1]
    U, V = np.meshgrid(np.linspace(.01, .99, nu), np.linspace(.005, .995, nv), indexing='ij'); uv = np.stack([U, V], -1).reshape(-1, 2); m = nu * nv; rim = np.r_[idx[:, 0], idx[-1, 1:], idx[::-1, -1][1:], idx[0, ::-1][1:-1]]; E = np.stack([rim, np.roll(rim, -1)], 1)
    ed = np.r_[np.c_[E[:, 0], E[:, 1], E[:, 1] + m], np.c_[E[:, 0], E[:, 1] + m, E[:, 0] + m]]; pa = np.concatenate([a.reshape(-1, 3), b.reshape(-1, 3)]); c = G.reshape(-1, 3).mean(0); g = np.cross(pa[ed[:, 1]] - pa[ed[:, 0]], pa[ed[:, 2]] - pa[ed[:, 0]]); ed = np.where(((g * (pa[ed].mean(1) - c)).sum(1) > 0)[:, None], ed, ed[:, ::-1])
    return Piece(nom, pa, np.r_[T, T[:, ::-1] + m, ed], os, image=np.concatenate([dehors, dedans], 1), uv=np.r_[uv * [.5, 1], uv * [.5, 1] + [.5, 0]], N=np.concatenate([n.reshape(-1, 3), -n.reshape(-1, 3)]))
TAILLE = 1.207
def ceinture(a, y=TAILLE): c, s = np.cos(a), np.sin(a); return np.stack([s * .143, 0 * a + y, .017 + c * np.where(c > 0, .101, .092)], -1), np.stack([s, 0 * a, c], -1)
ANG = np.radians([-163, -128, -92, -58, 58, 92, 128, 163]); PAS_ = .135; NJ = 6
def pan(a, s): P, n = ceinture(a); k = mix(.17, .34, step(.7, 1.6, np.abs(a))); f = k * s ** 1.12 + .012 * step(0, .08, s); return P + n * f[..., None] - np.stack([0 * s, s * .985, 0 * s], -1), n
for i, a in enumerate(ANG): s = np.arange(NJ + 1) * PAS_ + .02; CHAINES[f'pan{i}'] = ('pelvis', list(pan(np.full(NJ + 1, a), s)[0]))
def os_pans(A, S):
    A, S = A.ravel(), S.ravel(); W = {}; f = np.interp(A, ANG, np.arange(8)); i = np.minimum(f.astype(int), 6); t = f - i; gap = np.abs(A) < np.radians(58); t = np.where(gap, (A > 0) * 1., t); i = np.where(gap, 3, i)
    back = np.abs(A) > ANG[-1]; w2 = np.where(back, .5 + .5 * (np.pi - np.abs(A)) / (np.pi - ANG[-1]) * -1 + .5 * 0, 0); w2 = np.where(back, .5 * (np.abs(A) - ANG[-1]) / (np.pi - ANG[-1]), 0)
    j = np.clip((S - .02) / PAS_, 0, NJ - 1e-3); k = np.minimum(j.astype(int), NJ - 1); u = step(.70, 1.0, j - k); root = step(.05, .0, S)
    def put(c, w):
        for q in range(8):
            for r in range(NJ):
                m = (c == q) & (k == r)
                if m.any(): add(W, f'pan{q}_{r}', np.where(m, w * (1 - u) * (1 - root), 0.)); add(W, f'pan{q}_{min(r + 1, NJ - 1)}', np.where(m, w * u * (1 - root), 0.))
    put(i, (1 - t) * (1 - w2)); put(i + 1, t * (1 - w2)); put(np.where(i > 3, 0, 7), w2); add(W, 'pelvis', root); return W
def tenture(nom, a0, a1, L, dessin, creux=0., nu=7, nv=15, serre=0., tourne=0., lining=None):
    """one coat tail between two directions at the waist; L: how long at places across"""
    u = np.linspace(0, 1, nu)[:, None]; v = (np.linspace(0, 1, nv) ** 1.0)[None]; Lu = np.interp(u, np.linspace(0, 1, len(L)), L) if not isinstance(L, dict) else np.interp(u, list(L), list(L.values())); S = Lu * v; mid = (a0 + a1) / 2; A = np.radians(mid + tourne * v + (np.interp(u, [0, 1], [a0, a1]) - mid) * (1 - serre * v)); G, n = pan(np.broadcast_to(A, S.shape), S)
    G = G + n * (-creux + .010 * np.sin(np.pi * u) * v)[..., None]; w = 256; h = 512; uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); lu = np.interp(uu, list(L), list(L.values())) if isinstance(L, dict) else np.interp(uu, np.linspace(0, 1, len(L)), L); y = lu * vv; wide = np.radians(abs(a1 - a0)) * (.13 + .30 * y) * (1 - serre * vv); x = (uu - .5) * wide; low = lu - y; side = np.minimum(uu, 1 - uu) * wide; slope_ = np.gradient(lu, axis=1) * w / np.maximum(wide, 1e-3); low = low / np.hypot(1, slope_)
    im = dessin(x, y, np.minimum(low, side), low, uu, wide, lu); li = _doubl(uu, vv); p = nappe(nom, G, im, li, .0036, None); W = os_pans(np.broadcast_to(A, S.shape), S); p.poids = {k: np.r_[q, q] for k, q in W.items()}; return p
def _g(c, d, w, o=0.):   # gold braid at distance o..o+w from an edge
    c = np.where((np.abs(d - o - w / 2) < w / 2 + .0016)[..., None], OR[0] * .5, c); c = np.where((np.abs(d - o - w / 2) < w / 2)[..., None], OR[2], c); return np.where((np.abs(d - o - w * .35) < w * .18)[..., None], OR[3], c)
def _dia(c, x, y, x0, y0, w, h):
    d = np.abs(x - x0) / w + np.abs(y - y0) / h; c = np.where((d < 1.12)[..., None], OR[0] * .5, c); c = np.where((d < 1)[..., None], np.where((x < x0)[..., None], OR[3], OR[2]), c); return np.where((d < .42)[..., None], np.where((x < x0)[..., None], OR[2], OR[4]), c)
def doublure(x, y, e, low, u, w, L): c = mix(BLEU2, BLEU, step(.1, .7, y)[..., None]); c = np.where((np.abs(np.abs(u - .5) - .22 * (1 - y)) < .02)[..., None], BLEU2 * .85, c); c = np.where((e < .004)[..., None], NUIT, c); return c
_DB = []
def _doubl(u, v):
    if not _DB: w = .22 + 0 * u; _DB.append(doublure(0, .8 * v, np.minimum(np.minimum(u, 1 - u) * w, .8 - .8 * v), 0, u, w, .8))
    return _DB[0]
def pli(c, x, u, y, a, b): m = (np.sin(u * 9 + 1.3 * y * 6) > .55) & (y > .06); return np.where(m[..., None], b, c)
def pan_blanc_av(x, y, e, low, u, w, L):
    c = np.broadcast_to(BLANC, x.shape + (3,)).copy(); c = pli(c, x, u, y, BLANC, BLANC2); k = y - (.50 + .16 * u); c = np.where((k > 0)[..., None], NUIT, c); c = np.where(((k > 0) & (np.sin(u * 7 + y * 14) > .5))[..., None], NUIT2, c); c = np.where(((k > 0) & (e < .020))[..., None], BLEU, c); c = _g(c, k, .009); c = np.where((k > .02)[..., None], _g(c, np.where(u > .35, low, 1), .010), c); c = _g(c, u * w, .006); return _dia(c, x, y, 0, .42, .013, .024)
def pan_noir(x, y, e, low, u, w, L):
    c = np.broadcast_to(NOIR, x.shape + (3,)).copy(); c = pli(c, x, u, y, NOIR, NOIR2); k = y - (.46 + .10 * np.abs(u - .5) * 2); c = np.where((k > 0)[..., None], NUIT, c); c = np.where(((k > 0) & (np.abs(u - .55) < .14))[..., None], NUIT2, c); c = np.where(((k > .015) & (e < .024))[..., None], BLEU, c); c = _g(c, np.abs(k), .006); return _dia(_g(c, e, .009), x, y, 0, .485, .010, .020)
def pan_blanc_ar(x, y, e, low, u, w, L):
    c = np.broadcast_to(BLANC, x.shape + (3,)).copy(); c = pli(c, x, u, y, BLANC, BLANC2); c = _g(c, np.minimum(low, (1 - u) * w), .009); c = np.where((np.abs(u * w - .002) < .0018)[..., None], BLANC2 * .7, c); return _dia(c, x, y, .0, .50, .013, .026)
def pan_centre(x, y, e, low, u, w, L):
    c = np.broadcast_to(NOIR, x.shape + (3,)).copy(); c = pli(c, x, u, y, NOIR, NOIR2); k = y - (.44 + .10 * np.abs(u - .5) * 2); c = np.where((k > 0)[..., None], NUIT2, c); c = np.where(((k > 0) & (np.sin(u * 8 - y * 20) > .2))[..., None], BLEU2, c); c = _g(c, np.abs(k), .006); c = np.where(((np.abs(x) < .0016) & (k < 0) & (y > .15))[..., None], OR[2], c); c = _g(c, e, .009); return _dia(c, x, y, 0, .45, .010, .022)
def pan_bleu(x, y, e, low, u, w, L):
    c = mix(BLEU2, BLEU, step(.25, .8, y)[..., None]); c = np.where((np.abs(u - .5) < .10 * (1 + y))[..., None], mix(BLEU, C('4a63f0'), .5), c); c = np.where((np.abs(np.abs(u - .5) * w - .035 * step(.75, .55, y / L)) < .0016)[..., None], C('5f76f5'), c); return np.where((e < .0045)[..., None], NUIT, c)
def pans():
    R = []
    for s, c in ((1, 'l'), (-1, 'r')):
        def t(n, a0, a1, L, f, **k):
            if s > 0: return tenture(n + c, a0, a1, L, f, **k)
            g = lambda x, y, e, low, u, w, l: f(-x, y, e, low, 1 - u, w, l); L2 = {1 - q: v for q, v in reversed(list(L.items()))}; k = dict(k); k['tourne'] = -k.get('tourne', 0); return tenture(n + c, -a1, -a0, L2, g, **k)
        R += [t('avant_', 46, 82, {0: .60, .45: .78, .62: .86, 1: .60}, pan_blanc_av, serre=-.05, tourne=11), t('flanc_', 79, 114, {0: .60, .3: .72, .72: .84, 1: .62}, pan_noir, creux=-.004, serre=.02, tourne=5), t('blanc_', 110, 149, {0: .58, .5: .66, .9: .76, 1: .70}, pan_blanc_ar, serre=.06), t('centre_', 147, 178.5, {0: .58, .4: .64, .85: .74, 1: .66}, pan_centre, creux=-.004, serre=.07),
              t('bleu1_', 64, 100, {0: .60, .5: .86, 1: .62}, pan_bleu, creux=.014, serre=.15), t('bleu2_', 98, 138, {0: .62, .45: .90, 1: .60}, pan_bleu, creux=.014, serre=.15), t('bleu3_', 140, 176, {0: .60, .6: .84, 1: .62}, pan_bleu, creux=.014, serre=.12)]
    return R
def spline(P, n):
    P = np.array(P, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return np.stack([PchipInterpolator(t, P[:, i])(np.linspace(0, t[-1], n)) for i in range(3)], 1)
def col():
    B = [(0, 1.572, -.094), (.045, 1.570, -.084), (.080, 1.560, -.050), (.090, 1.545, -.005), (.082, 1.522, .040), (.066, 1.492, .078), (.066, 1.455, .100)]; T = [(0, 1.652, -.128), (.052, 1.652, -.122), (.104, 1.640, -.096), (.158, 1.606, -.040), (.128, 1.590, .040), (.092, 1.545, .092), (.070, 1.462, .112)]
    n = 17; T = [(0, 1.655, -.130), (.056, 1.654, -.124), (.110, 1.638, -.100), (.170, 1.600, -.050), (.128, 1.572, .035), (.085, 1.540, .090), (.070, 1.460, .112)]; b, t = spline(B, n), np.r_[spline(T[:4], 10), spline(T[3:], 8)[1:]]; m = lambda q: np.r_[(q * [-1, 1, 1])[::-1], q[1:]]; b, t = m(b), m(t); v = np.linspace(0, 1, 6)[None, :, None]; G = b[:, None] * (1 - v) + t[:, None] * v; out = unit(np.stack([b[:, 0], 0 * b[:, 0], b[:, 2] + .01], 1))[:, None]; G = G - out * (.012 * np.sin(np.pi * v))
    h, w = 160, 700; U, V = np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h)); a = np.abs(U - .5) * 2; long = .62; e = np.minimum((1 - V) * .085, (1 - a) * long / 2)
    def im(k): c = np.broadcast_to(BLEU * k, (h, w, 3)).copy(); c = np.where((np.sin(U * 40 + 2 * V) > .55)[..., None], BLEU2 * (k + .1), c); c = np.where((V < .22 + .1 * a)[..., None], BLEU2, c); c = np.where((np.abs(e - .009) < .0011)[..., None], NUIT, c); return np.where((e < .0022)[..., None], C('6f86ff'), c)
    p = nappe('col', G, im(1.), im(.92), .0045, lambda P: chair(np.c_[P[:, 0] * .55, np.minimum(P[:, 1], 1.500), P[:, 2]])); return p
# ---------- hard things: every facet has its own tone ----------
def _main(hote, c): P = hote(np.array([c, c + [.001, 0, 0], c + [0, .001, 0], c + [0, 0, .001]])); return np.linalg.det(P[1:] - P[0])
class Dur:
    def __init__(s): s.V, s.F, s.T, s.n = [], [], [], 0
    def ajoute(s, L, F, pal, hote, k=1., amb=.0):
        """L: (x, y, h) on the host; facets are toned as drawn, light from the upper left"""
        L = np.asarray(L, float); F = np.asarray(F, int); g = np.cross(L[F[:, 1]] - L[F[:, 0]], L[F[:, 2]] - L[F[:, 0]]); f = g[:, 2] < -1e-12; F = np.where(f[:, None], F[:, ::-1], F); n = unit(np.where(f[:, None], -g, g)); t = np.clip((n @ LUM) * 1.25 - .10 + amb, 0, .999); pal = np.array(pal) * k
        P = hote(L); F = F[:, ::-1] if _main(hote, L.mean(0)) < 0 else F; s.V.append(P[F].reshape(-1, 3)); s.F.append(np.arange(len(F) * 3).reshape(-1, 3) + s.n); s.n += len(F) * 3; s.T.append(pal[(t * len(pal)).astype(int)])
    def cote_exterieur(s, C0):
        """turns outward the facets that a mirrored host turned in"""
        return s
    def piece(s, nom, os): V, F, T = np.concatenate(s.V), np.concatenate(s.F), np.concatenate(s.T); return Piece(nom, V, F, os, teinte=T)
def etoile(w, h, c=.40, n=1):
    """outline of a four pointed star"""
    return np.array([(0, h), (w * c, h * c), (w, 0), (w * c, -h * c), (0, -h), (-w * c, -h * c), (-w, 0), (-w * c, h * c)])
def pyramide(D, O, at, z, base, pal, hote, **k): n = len(O); L = np.r_[np.c_[O + at, np.full(n, base)], [[at[0], at[1], z]]]; D.ajoute(L, [(i, (i + 1) % n, n) for i in range(n)], pal, hote, **k); mur(D, O + at, base, hote, pal)
def mur(D, O, h, hote, pal, low=-.004):
    n = len(O); L = np.r_[np.c_[O, np.full(n, h)], np.c_[O, np.full(n, low)]]; P = hote(L); F = np.array([(i, i + n, (i + 1) % n) for i in range(n)] + [((i + 1) % n, i + n, (i + 1) % n + n) for i in range(n)]); c = P[:n].mean(0); g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = (g * (P[F].mean(1) - c)).sum(1) < 0; F = np.where(bad[:, None], F[:, ::-1], F); D.V.append(P[F].reshape(-1, 3)); D.F.append(np.arange(len(F) * 3).reshape(-1, 3) + D.n); D.n += len(F) * 3; D.T.append(np.repeat(np.array(pal[1])[None], len(F), 0))
def anneau(D, O, I, at, z, base, pal, hote):
    """a frame between two outlines, raised to a ridge"""
    n = len(O); M = (O + I) / 2; L = np.r_[np.c_[O + at, np.full(n, base)], np.c_[M + at, np.full(n, z)], np.c_[I + at, np.full(n, base)]]; F = []
    for i in range(n): j = (i + 1) % n; F += [(i, j, n + i), (j, n + j, n + i), (n + i, n + j, 2 * n + i), (n + j, 2 * n + j, 2 * n + i)]
    D.ajoute(L, F, pal, hote); mur(D, O + at, base, hote, pal)
def bijou(D, at, w, h, hote, pal=OR, gem=GEMME, z=.009, t=.34, c=.40, base=.002, cg=.46):
    """gold star frame round a cut stone"""
    at = np.array(at, float); O = etoile(w, h, c); I = etoile(w * (1 - t), h * (1 - t), max(c, .44)); anneau(D, O, I, at, base + z * .8, base, pal, hote)
    if gem is not None: G = etoile(w * (1 - t) * 1.02, h * (1 - t) * 1.02, cg); T = G * .45; n = 8; L = np.r_[np.c_[G + at, np.full(n, base)], np.c_[T + at, np.full(n, base + z * .75)], [[at[0], at[1], base + z * .95]]]; D.ajoute(L, [f for i in range(n) for f in ((i, (i + 1) % n, n + i), ((i + 1) % n, n + (i + 1) % n, n + i), (n + i, n + (i + 1) % n, 2 * n))], gem, hote, amb=.05)
def barre(D, pts, w, hote, h=.006, pal=OR, base=.001, bouts=(0., 0.)):
    """a ridge along a line; `bouts`: width left at either end"""
    P = np.array(pts, float); d = np.gradient(P, axis=0) if len(P) > 2 else np.repeat((P[1:] - P[:1]), 2, 0); n = unit(np.c_[-d[:, 1], d[:, 0]]); k = np.ones(len(P)); k[0], k[-1] = bouts; k = k[:, None]; m = len(P); a, b = P + n * w / 2 * k, P - n * w / 2 * k; z = np.full(m, base); L = np.r_[np.c_[a, z], np.c_[P, base + h * np.maximum(k[:, 0], .25)], np.c_[b, z]]; F = []
    for i in range(m - 1): F += [(i, i + 1, m + i), (i + 1, m + i + 1, m + i), (m + i, m + i + 1, 2 * m + i), (m + i + 1, 2 * m + i + 1, 2 * m + i)]
    D.ajoute(L, F, pal, hote)
def dense(pts, n=4): P = np.array(pts, float); return np.concatenate([P[i] + (P[i + 1] - P[i]) * np.linspace(0, 1, n, endpoint=False)[:, None] for i in range(len(P) - 1)] + [P[-1:]])
# hosts: where a place on an ornament lies on him
def plat(f, s=1, D0=(0, 0), lisse=.0):
    """on whatever solid f is there, seen from the front (s=1) or from behind (-1)"""
    def h(L): x, y = L[:, 0] + D0[0], L[:, 1] + D0[1]; O = np.stack([x, y, 0 * x], 1); r = root(f, O, v3(0, 0, s), .28, 90); return np.stack([x, y, s * (r + L[:, 2])], 1)
    return h
def bras_hote(s, plus=.0, r=None):
    """L: metres round the arm from its outer side (toward the front is +), metres down it, outward"""
    o = v3(.866, .5, 0)
    def h(L):
        d = -L[:, 1]; ax = SHO + np.outer(d, DIR); R = (BRAS(d)[0] + GROS(d, np.full(len(d), s)) if r is None else r(d)) + plus; a = L[:, 0] / np.maximum(R, .02); q = R + L[:, 2]; P = ax + (np.cos(a) * q)[:, None] * o + (np.sin(a) * q)[:, None] * v3(0, 0, 1); return P * [s, 1, 1]
    return h
def tour_hote(y0, plus): 
    def h(L): a = L[:, 0] / .13; P, n = ceinture(a, y0); P[:, 1] += L[:, 1]; return P + n * (plus + L[:, 2])[:, None]
    return h
BRASSARD = lambda d: np.interp(d, [.262, .285, .31, .36, .44, .50, .515], [.056, .055, .0535, .049, .041, .036, .036])
def bande(D, hote, x0, x1, y, w, ep, pal, n=24, bord_=None):
    """a flat strap along x of a host"""
    x = np.linspace(x0, x1, n + 1); yy = y(x) if callable(y) else np.full(n + 1, y); pr = [(-w / 2, 0), (-w / 2, ep), (-w / 2 + .004, ep + .001), (w / 2 - .004, ep + .001), (w / 2, ep), (w / 2, 0)]; L = np.concatenate([np.stack([x, yy + a, np.full(n + 1, b)], 1) for a, b in pr]); P = hote(L); m = n + 1; F, T = [], []
    for k in range(5):
        for i in range(n): a, b, c, d = k * m + i, k * m + i + 1, (k + 1) * m + i, (k + 1) * m + i + 1; F += [(a, b, c), (b, d, c)]; T += [pal[0] if k == 2 else pal[1]] * 2
    F = np.array(F); g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); A = hote(L + [0, 0, .01]) - P; bad = (g * A[F].mean(1)).sum(1).sum() < 0; F = F[:, ::-1] if bad else F; D.V.append(P[F].reshape(-1, 3)); D.F.append(np.arange(len(F) * 3).reshape(-1, 3) + D.n); D.n += len(F) * 3; D.T.append(np.array(T))
CUIR = [NOIR * .70, NOIR2 * 1.15]
def pendeloque(nom, O, elements, parent='pelvis', recul=v3(0, 0, 0), fwd=v3(0, 0, 1), haut=v3(0, 1, 0)):
    """things hanging one under the other from O; each element: (kind, size...). Gives the piece; its bones go into CHAINES."""
    D = Dur(); y = 0.; side = unit(np.cross(haut, fwd)); W = []
    def hote(y0): return lambda L: O + np.outer(L[:, 0], side) + np.outer(L[:, 1] + y0, haut) + np.outer(L[:, 2], fwd)
    for e in elements:
        k = e[0]
        if k == 'bijou': w, h = e[1:3]; bijou(D, (0, 0), w, h, hote(y - h)); dos_(D, etoile(w, h), hote(y - h)); y -= 2 * h - .004
        elif k == 'losange': w, h = e[1:3]; O_ = etoile(w, h, .5); pyramide(D, O_, np.zeros(2), .007, .0, OR, hote(y - h)); dos_(D, O_, hote(y - h)); y -= 2 * h - .003
        elif k == 'fil': barre(D, [(0, 0), (0, -e[1])], .0035, hote(y), .002, bouts=(1, 1)); dos_(D, np.array([(-.0018, 0), (.0018, 0), (.0018, -e[1]), (-.0018, -e[1])]), hote(y)); y -= e[1]
        elif k == 'gland':
            r, l = e[1:3]; n = 10; a = np.arange(n) / n * 2 * np.pi; pr = [(.0015, 0, 2), (.0065, -.004, 2), (.0075, -.016, 3), (.0055, -.019, 1), (r * .62, -.030, 5), (r * .85, -l * .55, 5), (r, -l, 5), (r * .5, -l + .004, 6)]; P = np.array([[np.cos(b) * q * 1.15, h, np.sin(b) * q * .8] for q, h, _ in pr for b in a]); P = O + haut * y + P[:, :1] * side + P[:, 1:2] * haut + P[:, 2:] * fwd; F, T = [], []
            for i in range(len(pr) - 1):
                for j in range(n): c = pr[i + 1][2]; t = OR[c] if c < 5 else (NUIT if c == 6 else (BLEU if j % 2 else (BLEU2 if j % 4 else mix(BLEU, C('5f76f5'), .5)))); q, w_ = i * n + j, i * n + (j + 1) % n; F += [(q, w_, q + n), (w_, w_ + n, q + n)]; T += [t, t]
            F = np.array(F); g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); c = P[F].mean(1) - (O + haut * (y - l / 2)); c = c - np.outer(c @ haut, haut); F = F[:, ::-1] if (g * c).sum() < 0 else F; D.V.append(P[F].reshape(-1, 3)); D.F.append(np.arange(len(F) * 3).reshape(-1, 3) + D.n); D.n += len(F) * 3; D.T.append(np.array(T)); y -= l
    n = 4; CHAINES[nom] = (parent, [O + haut * (y * i / n) for i in range(n + 1)]); long = -y
    def os(P): t = np.clip(-((P - O) @ haut) / long * n, 0, n - .001); k = t.astype(int); u = step(.6, 1, t - k); W = {}; [add(W, f'{nom}_{r}', np.where(k == r, 1 - u, 0.) + np.where((k == r - 1), u, 0.) + (np.where(k == n - 1, u, 0.) if r == n - 1 else 0)) for r in range(n)]; return W
    return D.piece(nom, os)
def dos_(D, O, hote): n = len(O); c = O.mean(0); L = np.r_[np.c_[O, np.zeros(n)], [[c[0], c[1], -.004]]]; P = hote(L); F = np.array([(i, (i + 1) % n, n) for i in range(n)]); g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]).sum(0); f = hote(np.array([[0, 0, 1.]])) - hote(np.array([[0, 0, 0.]])); F = F[:, ::-1] if (g @ f[0]) > 0 else F; D.V.append(P[F].reshape(-1, 3)); D.F.append(np.arange(len(F) * 3).reshape(-1, 3) + D.n); D.n += len(F) * 3; D.T.append(np.repeat(OR[1][None], len(F), 0))
def pieces():
    R = pans() + [col()]; H = lambda X, Y, Z: manteau(X, Y, Z); jam = lambda X, Y, Z: pants(X, Y, Z); G1, Ld = r1, lambda *a: np.array(dos(*a))
    # ---- chest
    D = Dur(); f = plat(H); q = np.array(G1(650, 194)); chem = plat(lambda X, Y, Z: tronc(X, Y, Z) - .003)
    barre(D, dense([G1(574, 128), G1(600, 160), G1(636, 182)]), .0035, chem, .002, bouts=(1, 1)); barre(D, dense([G1(728, 128), G1(700, 160), G1(664, 182)]), .0035, chem, .002, bouts=(1, 1))
    bijou(D, q, .026, .036, chem, z=.012); pyramide(D, etoile(.008, .016, .5), q + [0, .038], .010, .002, OR, chem); pyramide(D, etoile(.007, .020, .5), q - [0, .042], .009, .002, OR, chem)
    for y, w in ((488, .014), (655, .008)): x, yy = G1(655, y); barre(D, [(x - w, yy + w * .4), (x, yy - w * .7), (x + w, yy + w * .4)], .0055, chem, .004, bouts=(.5, .5)); barre(D, [(x - w, yy + w * .4), (x, yy + w * .9), (x + w, yy + w * .4)], .004, chem, .004, bouts=(.5, .5))
    bijou(D, G1(470, 268), .036, .026, f, z=.011); pyramide(D, etoile(.013, .034, .3), np.array(G1(480, 436)), .008, .002, OR, f); barre(D, dense([G1(470, 400), G1(452, 422), G1(476, 456), G1(484, 500)]), .006, f, .004)
    s = np.array(G1(800, 292)); pyramide(D, etoile(.040, .036, .30), s, .014, .003, OR, f); a = np.arange(8) / 8 * 2 * np.pi; O = np.stack([np.sin(a), np.cos(a)], 1); m = np.array(G1(826, 246)); anneau(D, O * [.024, .022], O * [.015, .0135], m, .012, .003, OR, f); pyramide(D, O * .0145, m, .011, .003, GEMME, f)
    barre(D, dense([G1(826, 330), G1(832, 385)], 3), .007, f, .005, bouts=(1, .5)); bijou(D, G1(832, 418), .019, .024, f, z=.008); barre(D, dense([G1(832, 460), G1(832, 590)]), .012, f, .007, pal=[NOIR * .6, NOIR * .8, NOIR, NOIR2, NOIR2 * 1.4], bouts=(1, 1)); pyramide(D, etoile(.008, .013, .5), np.array(G1(832, 600)), .008, .002, OR, f)
    R.append(D.piece('poitrine', chair))
    # ---- back
    D = Dur(); f = plat(H, -1); c0 = Ld(400, 206); bijou(D, c0, .050, .060, f, z=.014, t=.30); bijou(D, c0 + [0, .073], .017, .020, f, z=.008)
    for s in (1, -1): barre(D, dense([c0 + [s * .046, .030], c0 + [s * .018, .058], c0 + [-s * .012, .078]], 3), .007, f, .006); barre(D, dense([c0 + [s * .040, -.026], c0 + [s * .020, -.052], c0 + [0, -.088]], 3), .008, f, .007, bouts=(.2, .2)); barre(D, dense([c0 + [s * .080, .012], c0 + [s * .052, .0]], 3), .007, f, .005, bouts=(.0, 1))
    R.append(D.piece('dos', chair))
    # ---- belts
    D = Dur(); T = tour_hote(TAILLE, .013); bande(D, T, -.13 * np.pi, .13 * np.pi, 0, .044, .006, CUIR, 40)
    at = lambda px, y=0: (np.arcsin(np.clip((face(180 + px / 2, 0)[0]) / .165, -1, 1)) * .13, y); T2 = tour_hote(TAILLE, .019); bijou(D, at(655), .036, .038, T2, z=.013); pyramide(D, etoile(.022, .027, .5), np.array(at(553)), .013, .002, OR, T2); pyramide(D, etoile(.018, .019, .5), np.array(at(815, .012)), .012, .002, OR, T2); pyramide(D, etoile(.018, .019, .5), np.array(at(815, -.014)), .012, .002, OR, T2)
    for px in (740, 782): pyramide(D, etoile(.0035, .0035, .6), np.array(at(px)), .003, .0, ACIER, T2)
    bk = .13 * np.radians(180 - 28); bijou(D, (bk, .002), .024, .030, T2, z=.011); barre(D, dense([(bk - .010, .004), (bk - .035, .016), (bk - .062, .030)], 3), .012, T2, .007, bouts=(1, 0)); bijou(D, (-.13 * np.radians(140), 0), .013, .026, T2, z=.008); bijou(D, (.13 * np.radians(98), 0), .020, .027, T2, z=.010)
    def biais(L):
        a = L[:, 0] / .15; y = 1.165 - .150 * np.clip(a / 1.6, 0, 1) ** 1.1 + L[:, 1]; O = np.stack([0 * a, y, 0 * a + .016], 1); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); r = root(jam, O, d, .28, 90); return O + d * (r + .002 + L[:, 2])[:, None]
    bande(D, biais, .0, .15 * .93, 0, .032, .005, CUIR, 16); pyramide(D, etoile(.009, .009, .4), np.array((.055, 0)), .009, .005, OR, biais); pyramide(D, etoile(.004, .004, .6), np.array((.085, 0)), .008, .005, OR, biais); R.append(D.piece('ceintures', lambda P: seul('pelvis')(P)))
    # ---- thigh strap, knees, boots
    D = Dur()
    def cuisse(L):
        a = L[:, 0] / .072; y = .905 + L[:, 1]; O = np.stack([0 * a - .0925, y, 0 * a + .014], 1); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); r = root(lambda X, Y, Z: np.where(X < -.004, jam(X, Y, Z), 1), O, d, .14, 60); return O + d * (r + .001 + L[:, 2])[:, None]
    bande(D, cuisse, -.072 * np.pi, .072 * np.pi, 0, .034, .005, CUIR, 22); pyramide(D, etoile(.012, .036, .3), np.array((-.020, 0)), .013, .005, OR, cuisse); barre(D, [(.008, .017), (.008, -.017)], .006, cuisse, .008, base=.005, bouts=(1, 1)); barre(D, [(-.012, .0), (.026, .0)], .005, cuisse, .009, base=.005, bouts=(1, 0)); R.append(D.piece('sangle', seul('thigh_r')))
    D = Dur(); g = plat(jam)
    for s in (-1, 1):
        at = lambda px, py: np.array((s * (-r2(px, py)[0] - .029 * 1.0), r2(px, py)[1])); k = at(484, 600); bijou(D, k, .017, .042, g, z=.010, t=.42, gem=[NOIR * .7, NUIT, NUIT2, BLEU2, BLEU]); barre(D, dense([k - [s * .012, .012], k - [0, .040], k - [0, .072]], 3), .008, g, .006, bouts=(.3, .4)); pyramide(D, etoile(.0075, .021, .5), k - [0, .094], .009, .002, OR, g)
    R.append(D.piece('genoux', cuisses))
    from corps import tige
    D = Dur(); g = plat(tige)
    for s in (-1, 1):
        c = s * .082; bijou(D, (c, .352), .013, .024, g, z=.009, gem=[NOIR * .7, NUIT, NUIT2, BLEU2, BLEU]); 
        for q in (-1, 1): barre(D, dense([(c + q * .034, .347), (c + q * .014, .328), (c, .298), (c, .262)], 3), .008, g, .007, bouts=(.1, .3)); barre(D, dense([(c + q * .030, .206), (c + q * .010, .190), (c, .166)], 3), .012, g, .008, bouts=(.1, .3))
        pyramide(D, etoile(.009, .018, .5), np.array((c, .196)), .011, .003, OR, g)
        for q in (-1, 1): bijou(D, (c + q * 0, .5), .001, .001, g) if 0 else None
    R.append(D.piece('bottes_or', cuisses))
    # ---- arms: plates, frames, bracers
    for s, c in ((1, 'l'), (-1, 'r')):
        nu, nv = 13, 9; th = np.linspace(-1, 1, nu)[:, None]; v = np.linspace(0, 1, nv)[None]; L = .205 - .085 * np.abs(th) ** .9; d0 = -.020 + .034 * np.abs(th) ** 1.3; d = d0 + (L - d0) * v; A = th * np.radians(56) * (1 - .10 * v); o = v3(.866, .5, 0); Rr = BRAS(np.maximum(d, 0))[0] + .024 + .016 * v ** 2 - .004 * np.abs(th) ** 2; ax = SHO + d[..., None] * DIR; Gp = (ax + (np.cos(A) * Rr)[..., None] * o + (np.sin(A) * Rr)[..., None] * v3(0, 0, 1)) * [s, 1, 1]
        h, w = 256, 256; U, V_ = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h)); Lu = .205 - .085 * np.abs(U) ** .9; e = np.minimum((1 - V_) * Lu * .75, (1 - np.abs(U)) * .072); im = np.broadcast_to(NOIR, (h, w, 3)).copy(); im = np.where((np.sin(U * 5 + V_ * 9) > .5)[..., None], NOIR2, im); im = _g(im, e, .006); im = np.where((np.abs(V_ * Lu - .055 - .03 * np.abs(U)) < .0012)[..., None], LIGNE, im)
        W = lambda P, c=c: (lambda t: {'upperarm_' + c: 1 - t, 'clavicle_' + c: t})(.45 * step(.06, -.01, ((P * [s, 1, 1] - SHO) @ DIR)))
        R.append(nappe('epauliere_' + c, Gp, im, np.broadcast_to(NOIR * .7, im.shape).copy(), .004, W))
        D = Dur(); pr = lambda d: BRAS(np.maximum(d, 0))[0] + .026 + .016 * np.clip((d + .012) / .215, 0, 1) ** 2; g = bras_hote(s, .0, pr); m = lambda L: [(x * 1., y) for x, y in L]
        bijou(D, (0, -.030), .015, .026, g, z=.009); bijou(D, (0, -.080), .024, .030, g, z=.009, t=.40, gem=None if s < 0 else GEMME)
        for q in (-1, 1): barre(D, dense([(q * .030, -.020), (q * .040, -.052), (q * .022, -.066), (q * .034, -.098), (q * .014, -.112), (q * .026, -.142)], 2), .008, g, .006); barre(D, dense([(q * .050, -.100), (q * .034, -.140), (0, -.196)], 3), .010, g, .007, bouts=(0, .3)); barre(D, dense([(q * .008, -.112), (q * .003, -.140), (0, -.172)], 2), .008, g, .006, bouts=(.4, 0))
        if s > 0: P0 = np.array((.0, -.124)); O = etoile(.026, .034, .56); L_ = np.r_[np.c_[O + P0, np.full(8, .004)], np.c_[O * .5 + P0, np.full(8, .020)], [[P0[0], P0[1], .023]]]; D.ajoute(L_, [z_ for i in range(8) for z_ in ((i, (i + 1) % 8, 8 + i), ((i + 1) % 8, 8 + (i + 1) % 8, 8 + i), (8 + i, 8 + (i + 1) % 8, 16))], GEMME, g, amb=.05); anneau(D, etoile(.031, .040, .56), O, P0, .010, .003, OR, g)
        R.append(D.piece('epaule_or_' + c, W))
        D = Dur(); H2 = bras_hote(s, 0, lambda d: BRAS(d)[0] + GROS(d, np.full(len(d), s)))
        if s > 0: barre(D, [(.040, -.093), (.040, -.123)], .005, H2, .006, bouts=(1, 1)); barre(D, [(.058, -.093), (.058, -.123)], .005, H2, .006, bouts=(1, 1)); barre(D, [(.040, -.095), (.058, -.095)], .005, H2, .006, bouts=(1, 1)); barre(D, [(.040, -.121), (.058, -.121)], .005, H2, .006, bouts=(1, 1)); anneau(D, np.array([(-.010, .013), (.010, .013), (.010, -.013), (-.010, -.013)]), np.array([(-.005, .008), (.005, .008), (.005, -.008), (-.005, -.008)]), np.array((.045, -.143)), .007, .002, OR, H2); R.append(D.piece('boucles_bras', seul('upperarm_l')))
        # bracer
        n = 26; ds = np.array([.262, .264, .285, .287, .310, .312, .36, .42, .47, .495, .497, .515, .516, .552]); a = np.arange(n + 1) / n * 2 * np.pi; bump = np.array([-.006, .002, .002, 0, 0, .0, 0, 0, 0, 0, .003, .003, -.0075, -.0085]); gr = np.stack([(SHO + di * DIR + v3(0, 0, -.003)) + (BRASSARD(di) + bu + .006 * np.maximum(0, np.cos(a)) * (di < .27))[:, None] * (np.cos(a)[:, None] * o + np.sin(a)[:, None] * v3(0, 0, 1)) - DIR * (.022 * np.maximum(0, np.cos(a)) ** 2 * (di < .30))[:, None] for di, bu in zip(ds, bump)], 1) * [s, 1, 1]
        h, w = 256, 256; U, V_ = np.meshgrid(np.linspace(0, 2 * np.pi, w), np.linspace(0, 1, h)); dd = np.interp(V_, np.linspace(0, 1, len(ds)), ds); im = np.broadcast_to(NOIR, (h, w, 3)).copy(); im = np.where((np.cos(U * 2 + dd * 40) > .6)[..., None], NOIR2, im); im = np.where((np.abs(dd - .298) < .012)[..., None], NOIR * .7, im); im = np.where((np.abs(np.abs(dd - .298) - .0125) < .0012)[..., None], LIGNE, im); im = np.where((np.abs(np.cos(U) + .55) < .02)[..., None], LIGNE, im); im = np.where((dd < .266)[..., None], NOIR2 * 1.2, im); im = np.where((dd > .494)[..., None], OR[2], im); im = np.where((np.abs(dd - .4945) < .0015)[..., None], LIGNE, im); im = np.where((dd > .511)[..., None], OR[1], im); im = np.where((dd > .5155)[..., None], NOIR, im)
        N = unit(np.cross(np.gradient(gr, axis=1), np.gradient(gr, axis=0)) * s); R.append(nappe('brassard_' + c, gr, im, np.broadcast_to(NOIR * .6, im.shape).copy(), .0015, seul('lowerarm_' + c), N=N * np.sign((N * (gr - gr.mean(0, keepdims=True))).sum())))
        D = Dur(); g = bras_hote(s, .002, BRASSARD); I = etoile(.013, .034, .5); anneau(D, etoile(.026, .056, .42), I, np.array((0, -.340)), .012, .002, OR, g); pyramide(D, I * .75, np.array((0, -.340)), .008, .001, GEMME if s > 0 else [NOIR * .7, NUIT, NUIT2, BLEU2, BLEU], g)
        for q in (-1, 1): barre(D, dense([(q * .038, -.300), (q * .022, -.322), (q * .010, -.300), (0, -.262)], 3), .010, g, .009, bouts=(0, .2)); barre(D, dense([(q * .026, -.360), (q * .012, -.398), (0, -.432)], 3), .008, g, .007, bouts=(0, .2)); barre(D, dense([(q * .032, -.470), (q * .016, -.488), (0, -.476)], 3), .010, g, .008, bouts=(0, 1)); barre(D, dense([(q * .030, -.520), (q * .012, -.506), (0, -.520)], 3), .008, g, .008, bouts=(0, 1))
        bijou(D, (0, -.496), .020, .032, g, z=.012); R.append(D.piece('brassard_or_' + c, seul('lowerarm_' + c)))
        D = Dur(); hm = bras_hote(s, .0, lambda d: np.interp(d, [.52, .56, .60], [.027, .021, .017])); bijou(D, (.0, -.556), .013, .019, hm, z=.007)
        for q in (-1, 1): barre(D, dense([(q * .028, -.535), (q * .016, -.560), (0, -.590)], 3), .007, hm, .006, bouts=(0, .2))
        R.append(D.piece('main_or_' + c, seul('hand_' + c)))
    # ---- what hangs
    ens = lambda X, Y, Z: np.minimum(jam(X, Y, Z), manteau(X, Y, Z))
    def devant(x, y0, y1, plus=.016): y = np.linspace(y0, y1, 12); r = root(ens, np.stack([0 * y + x, y, 0 * y], 1), v3(0, 0, 1), .28, 90); return v3(x, y0, r.max() + plus)
    x, y = r1(553, 782); R.append(pendeloque('gland0', devant(x, y, .87), [('losange', .007, .010), ('bijou', .015, .022), ('gland', .021, .165)]))
    x, y = r1(825, 790); R.append(pendeloque('gland1', devant(x + .012, y, .80), [('losange', .008, .012), ('losange', .010, .014), ('bijou', .021, .034), ('losange', .008, .013), ('losange', .009, .015), ('gland', .014, .100)]))
    P, n = ceinture(np.radians(np.array([152.]))); R.append(pendeloque('gland2', P[0] + n[0] * .034 + v3(0, -.030, 0), [('bijou', .019, .026), ('losange', .013, .015), ('gland', .021, .135)], fwd=unit(n[0] + v3(0, .36, 0)), haut=unit(v3(0, 1, 0) - n[0] * .36)))
    c1 = c0 - [0, .100]; r = root(H, np.array([[c1[0], c1[1], 0.]]), v3(0, 0, -1), .28, 90)[0]; R.append(pendeloque('gland3', v3(c1[0], c1[1], -r - .010), [('bijou', .010, .014), ('gland', .013, .075)], parent='spine_03', fwd=v3(0, 0, -1)))
    D = Dur(); bijou(D, (0, 1.612), .018, .025, lambda L: np.stack([L[:, 0], L[:, 1], -.1015 - .43 * (L[:, 1] - 1.612) - L[:, 2]], 1), z=.008); R.append(D.piece('col_or', lambda P: chair(np.c_[P[:, 0], np.minimum(P[:, 1], 1.5), P[:, 2]]))); return R
def _dessus(f, L):
    """on top of the shoulder: x across, second place read as front to back"""
    x = L[:, 0]; z = (L[:, 1] - 1.512) * 3 - .030; O = np.stack([x, 0 * x + 1.42, z], 1); r = root(f, O, v3(0, 1, 0), .25, 90); return O + np.outer(r + L[:, 2], v3(0, 1, 0))
def boucles():
    """earrings, in the drawing of the head"""
    R = []
    for s, c in ((1, 'l'), (-1, 'r')):
        O = tete(v3(s * .0755, 1.4475, -.0170)); D = Dur(); k = .0; hs = lambda L, f: O + np.stack([L[:, 0] * .55, L[:, 1], L[:, 2] * f + L[:, 0] * 0], 1)
        for f in (1, -1):
            h = lambda L, f=f: hs(L, f); a = np.arange(8) / 8 * 2 * np.pi; o = np.stack([np.sin(a), np.cos(a)], 1); anneau(D, o * .0062, o * .0036, np.array((0, -.004)), .002, .0, OR, h); K = np.array([(0, .016), (.0085, 0), (0, -.044), (-.0085, 0)]); I = np.array([(0, .011), (.0058, 0), (0, -.030), (-.0058, 0)]); at = np.array((0, -.028)); anneau(D, K, I, at, .0045, .0, OR, h); pyramide(D, I, at, .0055, .001, GEMME, h, amb=.08)
        # both faces must look outward
        V, F = np.concatenate(D.V), np.concatenate(D.F); V[:, 0] = O[0] + (V[:, 0] - O[0]) * 1.6; g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); m = V[F].mean(1) - O; b = g[:, 2] * np.sign(m[:, 2]) < 0; F = np.where(b[:, None], F[:, ::-1], F); CHAINES['boucle_' + c] = ('Head', [O, O - v3(0, .072, 0)]); R.append(Piece('boucle_' + c, V, F, seul(f'boucle_{c}_0'), teinte=np.concatenate(D.T)))
    return R
