"""Common ground of this character: his joints, his measures, solids as distance fields, pieces of clothing and how they are painted.
Metres, Y up, he faces +Z, his left is +X. Bound with his arms 30 degrees out, like Suzu, so that her filmed clips fit his bones."""
import os, sys, numpy as np, cv2
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
import fast_simplification as fs
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(ICI, '..', 'heros'))
from sdf import Grid, smax, smin, poly, capsule, ellipsoid
from raster import normals
v3 = lambda *a: np.array(a, float)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
mix = lambda a, b, t: a + (b - a) * t
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)

# ---------- joints (left side; the right one mirrors it) ----------
DIR = unit(v3(0.5, -0.866, 0)); SHO = v3(0.172, 1.500, -0.036); UP, LOW = 0.275, 0.250
J = {'pelvis': v3(0, 1.055, .014), 'spine_01': v3(0, 1.165, .020), 'spine_02': v3(0, 1.270, .020), 'spine_03': v3(0, 1.385, .006), 'neck_01': v3(0, 1.535, -.030), 'Head': v3(0, 1.618, -.008),
     'clavicle_l': v3(.020, 1.505, .006), 'upperarm_l': SHO, 'lowerarm_l': SHO + DIR * UP + v3(0, 0, -.004), 'hand_l': SHO + DIR * (UP + LOW),
     'thigh_l': v3(.095, 1.060, .020), 'calf_l': v3(.088, .600, .010), 'foot_l': v3(.082, .125, -.030), 'ball_l': v3(.082, .030, .095), 'ball_leaf_l': v3(.082, .020, .165)}
ELB, WRI = J['lowerarm_l'], J['hand_l']
MAIN = 1.27                      # his hands against hers
TETE = 0.90                      # the head bone makes the drawn head this much of its size
DESSIN = v3(0, 1.408, -.006)     # where the head joint lies in the drawing of the head
def tete(P): return np.asarray(P, float) - DESSIN + J['Head']   # drawn place -> bound place

# ---------- solids ----------
def table(T):
    T = np.array(T, float); T = T[np.argsort(T[:, 0])]; f = [PchipInterpolator(T[:, 0], T[:, i]) for i in range(1, T.shape[1])]
    return lambda y: [k(np.clip(y, T[0, 0], T[-1, 0])) for k in f]
def section(X, Y, Z, T, e=2.3, ends=None):
    """height, half width, depth in front, depth behind, middle from front to back (, middle from side to side)"""
    T = np.array(T, float); lo, hi = T[:, 0].min(), T[:, 0].max(); r = table(T)(np.asarray(Y)); w, f, b, z0 = r[:4]; x = X - (r[4] if len(r) > 4 else 0)
    q = Z - z0; d = np.where(q > 0, f, b); a = np.abs(x) / w; c = np.abs(q) / d; l = (a ** e + c ** e) ** (1 / e) + 1e-9
    g = l ** (1 - e) * np.hypot(a ** (e - 1) / w, c ** (e - 1) / d); o = np.maximum((l - 1) / np.maximum(g, 1e-6), -np.minimum(w, d))
    over = np.maximum(np.maximum(lo - Y, Y - hi), 0); return np.where(over > 0, np.hypot(np.maximum(o, 0), over), o)
TRONC = [[1.02, .150, .095, .105, .015], [1.08, .150, .098, .110, .013], [1.14, .141, .092, .098, .015], [1.20, .128, .087, .085, .018], [1.26, .125, .087, .080, .019], [1.32, .137, .092, .086, .016],
         [1.38, .150, .097, .092, .010], [1.43, .156, .094, .094, .003], [1.48, .148, .078, .086, -.008], [1.52, .110, .055, .066, -.020], [1.55, .060, .044, .054, -.026]]
BRAS = table([[0, .054], [.05, .055], [.12, .048], [.20, .043], [.275, .040], [.33, .042], [.42, .036], [.50, .029], [.53, .026]])
JAMBE = [[.27, .040, .040, .044], [.33, .044, .043, .052], [.38, .051, .047, .061], [.45, .056, .051, .067], [.54, .053, .056, .060], [.60, .054, .062, .056], [.66, .057, .064, .058], [.76, .064, .071, .067], [.86, .070, .080, .078], [.96, .073, .087, .092], [1.04, .070, .088, .102], [1.10, .062, .084, .098]]
def seg(X, Y, Z, a, b):
    e = b - a; t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1] + (Z - a[2]) * e[2]) / (e @ e), 0, 1); return np.sqrt((X - a[0] - e[0] * t) ** 2 + (Y - a[1] - e[1] * t) ** 2 + (Z - a[2] - e[2] * t) ** 2), t
def bras(X, Y, Z):
    """distance to the axis of the nearer arm and how far down it"""
    ax = np.abs(X); a, ta = seg(ax, Y, Z, SHO, ELB); b, tb = seg(ax, Y, Z, ELB, WRI + DIR * .03); return np.where(a < b, a, b), np.where(a < b, ta * UP, UP + tb * (LOW + .03))
def tronc(X, Y, Z):
    d = section(X, Y, Z, TRONC, 2.4); ax = np.abs(X); d = smin(d, seg(ax, Y, Z, v3(.03, 1.515, -.028), SHO + v3(-.012, .004, 0))[0] - .040, .045)
    d = smin(d, ellipsoid2(ax, Y, Z, (.062, 1.405, .062), (.068, .050, .044)), .035)   # chest
    n, t = seg(X, Y, Z, v3(0, 1.50, -.032), v3(0, 1.66, -.008)); return smin(d, n - mix(.054, .049, t), .035)
def ellipsoid2(X, Y, Z, c, r): a = np.sqrt(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2); return (a - 1) * min(r)
def corps(X, Y, Z, plus=None):
    r, down = bras(X, Y, Z); a = r - BRAS(down)[0] - (0 if plus is None else plus(down, X)); return smin(tronc(X, Y, Z), a, .030)
def jambe(X, Y, Z):
    ax = np.abs(X); T = [r + [np.interp(r[0], [J['foot_l'][1], .60, 1.06], [-.030, .010, .020]), np.interp(r[0], [J['foot_l'][1], .60, 1.06], [.082, .088, .095])] for r in JAMBE]; return section(ax, Y, Z, T, 2.2)
def root(f, O, D, far=.35, n=60):
    """first outer surface met from far away on the way back to O along D"""
    O, D = np.broadcast_arrays(np.asarray(O, float), np.asarray(D, float)); t = np.linspace(far, 0, n); hit = np.zeros(len(O)); done = np.zeros(len(O), bool); last = np.full(len(O), 1e9)
    for k in t:
        P = O + D * k; d = f(P[:, 0], P[:, 1], P[:, 2]); now = (d <= 0) & ~done; s = np.where(now, last / np.maximum(last - d, 1e-9), 0); hit = np.where(now, k + (1 - s) * (t[0] - t[1]), hit); done |= now; last = np.where(done, last, d)
    return hit
def slope(f, P, h=.002):
    g = np.stack([f(*(P + h * e).T) - f(*(P - h * e).T) for e in np.eye(3)], 1); return unit(g)

# ---------- which bones carry it ----------
OS = []          # names, filled by assembler
def poids(n): return {}
def add(W, name, w): W[name] = W.get(name, 0) + w
def chair(P):
    """trunk, neck and arms"""
    X, Y, Z = P.T; r, down = bras(X, Y, Z); gap = r - BRAS(down)[0]; core = tronc(X, Y, Z); W = {}; pit = step(1.46, 1.40, Y)
    s = step(mix(.020, .045, pit), mix(-.020, -.035, pit), gap - core); bent = step(UP - .032, UP + .032, down); wr = step(UP + LOW - .012, UP + LOW + .015, down)
    for c, k in (('l', X >= 0), ('r', X < 0)): add(W, 'upperarm_' + c, s * (1 - bent) * k); add(W, 'lowerarm_' + c, s * bent * (1 - wr) * k); add(W, 'hand_' + c, s * wr * k)
    cl = step(.04, .125, np.abs(X)) * step(1.40, 1.485, Y) * .72; L = [1.165, 1.270, 1.395, 1.530, 1.612]; B = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']
    for i, b in enumerate(B):
        so = .028 if i in (3, 4) else .045; a = 1 if i == 0 else step(L[i - 1] - so, L[i - 1] + so, Y); z = 1 if i == 5 else 1 - step(L[i] - so, L[i] + so, Y); add(W, b, np.minimum(a, z) * (1 - s) * (1 - cl))
    for c, k in (('l', X >= 0), ('r', X < 0)): add(W, 'clavicle_' + c, cl * (1 - s) * k)
    return W
def cuisses(P):
    X, Y, Z = P.T; W = {}; hip = step(1.125, 1.005, Y - .25 * np.maximum(0, -(Z - .02))); knee = step(.645, .555, Y); an = step(.165, .105, Y + .25 * np.minimum(0, Z + .03)); ba = step(.075, .115, Z) * step(.13, .09, Y); lf = step(-.022, .022, X)
    add(W, 'pelvis', 1 - hip)
    for c, k in (('l', lf), ('r', 1 - lf)): add(W, 'thigh_' + c, hip * (1 - knee) * k); add(W, 'calf_' + c, hip * knee * (1 - an) * k); add(W, 'foot_' + c, hip * an * (1 - ba) * k); add(W, 'ball_' + c, hip * an * ba * k)
    return W
def seul(name): return lambda P: {name: np.ones(len(P))}
def cote(name): return lambda P: {name + '_l': (P[:, 0] >= 0) * 1., name + '_r': (P[:, 0] < 0) * 1.}

# ---------- pieces ----------
class Piece:
    """A mesh, the bones that carry it, and its paint: `peint(P, N)` for a solid unwrapped later, or `image` with uv for a sheet, or one colour for each face (`teinte`)."""
    def __init__(s, nom, V, F, os, peint=None, image=None, uv=None, teinte=None, N=None, dens=1.0): s.nom, s.V, s.F, s.os, s.peint, s.image, s.uv, s.teinte, s.dens = nom, np.asarray(V, float), np.asarray(F, int), os, peint, image, uv, teinte, dens; s.N = normals(s.V, s.F) if N is None else N
def solide(f, lo, hi, h, n, blur=0.6):
    """field -> light mesh of about n triangles that keeps the normals of the fine one"""
    g = Grid(lo, hi, h); d = f(g.X, g.Y, g.Z); v, t = g.mesh(d, 0, blur)
    if np.einsum('ij,ij->', v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])) < 0: t = t[:, ::-1]
    N = normals(v, t); p, q = fs.simplify(v.astype(np.float32), t.astype(np.int32), target_count=n, agg=4); p = p.astype(float); d_, i = cKDTree(v).query(p, k=4); w = 1 / (d_ + 1e-5); M = unit((N[i] * w[:, :, None]).sum(1)); G = normals(p, q); bad = (M * G).sum(1) < .2; M[bad] = G[bad]
    u = np.unique(q); r = np.full(len(p), -1); r[u] = np.arange(len(u)); return p[u], r[q], M[u]
def garder(V, F, N, k):
    F = F[k]; u = np.unique(F); r = np.full(len(V), -1); r[u] = np.arange(len(u)); return V[u], r[F], N[u]

# ---------- paint ----------
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)
NOIR, NOIR2, LIGNE = C('2c2833'), C('3a3543'), C('15131b'); BLEU, BLEU2, NUIT, NUIT2 = C('2335d6'), C('1a26a4'), C('1c2058'), C('262c74'); BLANC, BLANC2 = C('ecebf5'), C('cfcde4'); PEAU, PEAU2 = C('f6ddcf'), C('e6bfb0')
OR = [C(c) for c in ('6b4d36', '9a7450', 'c79e6b', 'e9c893', 'fdeccb')]; GEMME = [C(c) for c in ('10206e', '1a3bd0', '2f66ff', '7db4ff', 'e2f1ff')]
VIOLET = [C(c) for c in ('1d0f52', '4a1fc0', '7a3cff', 'b48bff', 'f0e2ff')]; ACIER = [C(c) for c in ('4a4760', '7b7892', 'a9a6bd', 'd4d2e2', 'f8f8ff')]
class Toile:
    """A drawing in metres: x to the right, y up."""
    def __init__(s, x0, y0, x1, y1, ppm, fond): s.x0, s.y1, s.k = x0, y1, ppm; s.im = np.empty((int((y1 - y0) * ppm), int((x1 - x0) * ppm), 3), np.float32); s.im[:] = fond
    def p(s, pts): q = np.asarray(pts, float).reshape(-1, 2); return np.round(np.stack([(q[:, 0] - s.x0) * s.k, (s.y1 - q[:, 1]) * s.k], 1) * 16).astype(np.int32)
    def plein(s, pts, c, a=1.0):
        m = np.zeros(s.im.shape[:2], np.uint8); cv2.fillPoly(m, [s.p(pts)], 255, cv2.LINE_AA, 4); m = (m / 255. * a)[..., None].astype(np.float32); s.im = s.im * (1 - m) + np.asarray(c, np.float32) * m; return s
    def trait(s, pts, c, w, ferme=False, a=1.0):
        m = np.zeros(s.im.shape[:2], np.uint8); cv2.polylines(m, [s.p(pts)], ferme, 255, max(1, int(round(w * s.k))), cv2.LINE_AA, 4); m = (m / 255. * a)[..., None].astype(np.float32); s.im = s.im * (1 - m) + np.asarray(c, np.float32) * m; return s
    def galon(s, pts, w, ferme=False):
        """a drawn gold braid: dark edges, a light and a dark half"""
        s.trait(pts, OR[0] * .55, w + .0028, ferme); s.trait(pts, OR[2], w, ferme); q = np.asarray(pts, float); s.trait(q + [-w * .18, w * .18], OR[3], w * .38, ferme); return s
    def lire(s, x, y):
        X = np.clip((x - s.x0) * s.k - .5, 0, s.im.shape[1] - 1.01).astype(np.float32); Y = np.clip((s.y1 - y) * s.k - .5, 0, s.im.shape[0] - 1.01).astype(np.float32); i, j = Y.astype(int), X.astype(int); a, b = (Y - i)[:, None], (X - j)[:, None]; m = s.im
        return (m[i, j] * (1 - b) + m[i, j + 1] * b) * (1 - a) + (m[i + 1, j] * (1 - b) + m[i + 1, j + 1] * b) * a
def face(x, y): return ((x - 512) / 808., (1500 - y) / 808.)            # a dot of the front drawing
def r1(x, y): return face(180 + x / 2, 150 + y / 2)                     # of its enlargement, chest
def r2(x, y): return face(180 + x / 2, 680 + y / 2)                     # legs
def dos(x, y): return ((512 - (270 + x / 1.633)) / 808., (1500 - (150 + y / 1.633)) / 808.)   # back drawing, seen from the front
def peindre(c, m, col): m = np.asarray(m, float)[:, None]; return c * (1 - m) + np.asarray(col, float) * m
def bord(d, w=.0009): return np.clip(.5 - d / w, 0, 1)                  # inside of a painted edge
