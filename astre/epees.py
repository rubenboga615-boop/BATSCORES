"""His two swords, 1.20 m each: `python3 epees.py` writes epees.glb. x across, y along (pommel up, blade down), z through; the hand holds them at the origin."""
from habits import *
import assembler as A
K = 1.2 / 1275
def y_(py): return (320 - py) * K
def pt(x, py): return np.array([x * K, y_(py)])
class Epee(Dur):
    """what is drawn on one face is put on both, and mirrored left to right where asked"""
    def deux(s, f, miroir=True):
        for z in (1, -1):
            for m in ((1, -1) if miroir else (1,)): f(lambda L, z=z, m=m: np.stack([L[:, 0] * m, L[:, 1], L[:, 2] * z], 1))
def corne(D, pts, w, base, h, pal):
    """a curved horn: a line whose width is given at each point, raised to a ridge"""
    P = np.array([pt(*p) for p in pts]); n = 4; t = np.linspace(0, len(P) - 1, (len(P) - 1) * n + 1)
    from scipy.interpolate import PchipInterpolator as I
    Q = I(np.arange(len(P)), P)(t); W = np.interp(t, np.arange(len(P)), w) * K; d = unit(np.gradient(Q, axis=0)); a = np.stack([-d[:, 1], d[:, 0]], 1) * W[:, None] / 2; m = len(Q); H = base + h * np.minimum(1, W / max(W.max(), 1e-9) + .25) * (W > 1e-6)
    L = np.r_[np.c_[Q + a, np.zeros(m)], np.c_[Q, H], np.c_[Q - a, np.zeros(m)]]; F = [f for i in range(m - 1) for k in (0, m) for f in ((k + i, k + i + 1, k + m + i), (k + i + 1, k + m + i + 1, k + m + i))]
    D.deux(lambda host: D.ajoute(L, F, pal, host))
def pierre(D, py, w, h, z, pal, gem): D.deux(lambda host: bijou(D, (0, y_(py)), w * K, h * K, host, pal=pal, gem=gem, z=z * .55, base=z * .45, t=.42, c=.44, cg=.5), False)
def lame(D, bord_, coeur, ep, acier, tons, graine):
    """steel edges and a core cut in slanting facets"""
    B = np.array([pt(*p) for p in bord_]); C_ = np.array([pt(*p) for p in coeur]); ys = np.unique(np.r_[B[:, 1], C_[:, 1], np.linspace(C_[-1, 1], C_[0, 1], 26)])[::-1]; bx = np.interp(-ys, -B[:, 1], B[:, 0]); cx = np.minimum(np.interp(-ys, -C_[:, 1], C_[:, 0], right=0), bx * .98); n = len(ys); z = ep * np.clip(bx / bx.max() * 1.4, .0, 1); L = np.r_[np.c_[bx, ys, 0 * ys], np.c_[cx, ys, z * .85]]; F = [f for i in range(n - 1) for f in ((i, i + 1, n + i), (i + 1, n + i + 1, n + i))]
    D.deux(lambda host: D.ajoute(L, F, acier, host, amb=.12)); rng = np.random.default_rng(graine)
    # the core: long slivers between a jagged middle and the steel
    mx = rng.uniform(-.55, .55, n) * cx; M = np.r_[np.c_[cx, ys, z * .85], np.c_[mx, ys, z], np.c_[-cx, ys, z * .85]]; T = []; G = []
    for k in (0, n):
        ton = 0; reste = 0
        for i in range(n - 1):
            if reste <= 0: ton = (ton + 1 + rng.integers(len(tons) - 1)) % len(tons); reste = rng.integers(3, 9)
            reste -= 1
            G += [(k + i, k + i + 1, k + n + i), (k + i + 1, k + n + i + 1, k + n + i)]; T += [tons[ton], tons[ton if reste > 0 else (ton + 1) % len(tons)]]
    G, T = np.array(G), np.array(T); keep = np.linalg.norm(np.cross(M[G[:, 1]] - M[G[:, 0]], M[G[:, 2]] - M[G[:, 0]]), axis=1) > 1e-10; G, T = G[keep], T[keep]
    for s in (1, -1): P = M * [1, 1, s]; H = G if np.cross(P[G[0, 1]] - P[G[0, 0]], P[G[0, 2]] - P[G[0, 0]])[2] * s > 0 else G[:, ::-1]; D.V.append(P[H].reshape(-1, 3)); D.F.append(np.arange(len(H) * 3).reshape(-1, 3) + D.n); D.n += len(H) * 3; D.T.append(T)
def ame(D, pts, h, ton):
    """the dark plate behind the guard's horns"""
    q = np.array([pt(*p) for p in pts]); O = np.r_[q, q[::-1] * [-1, 1]]; c = np.array([0, (q[0, 1] + q[-1, 1]) / 2]); n = len(O); D.deux(lambda host: D.ajoute(np.r_[np.c_[O, np.full(n, h * .4)], [[c[0], c[1], h]]], [(i, (i + 1) % n, n) for i in range(n)], [ton * .7, ton, ton * 1.35], host), False)
def poignee(D, py0, py1, r, pal, lien):
    """the grip: eight sides, a crossed cord"""
    n = 8; ys = np.linspace(y_(py0), y_(py1), 9); a = np.arange(n) / n * 2 * np.pi; P = np.concatenate([np.stack([np.cos(a) * r, 0 * a + y, np.sin(a) * r * .8], 1) for y in ys]); F, T = [], []
    for i in range(8):
        for k in range(n): p, q = i * n + k, i * n + (k + 1) % n; F += [(p, q, p + n), (q, q + n, p + n)]; T += [pal[(i + k) % 2]] * 2
    D.V.append(P[np.array(F)].reshape(-1, 3)); D.F.append(np.arange(len(F) * 3).reshape(-1, 3) + D.n); D.n += len(F) * 3; D.T.append(np.array(T))
    for i in range(4):
        yy = ys[i * 2 + 1]; D.deux(lambda host: pyramide(D, etoile(.0055, .0085, .5), np.array((0, yy)), r * .8 + .004, r * .8, lien, host), False)
def premiere():
    D = Epee(); G = lambda pts, w, b=.004, h=.010: corne(D, pts, w, b, h, OR)
    lame(D, [(16, 455), (34, 500), (57, 556), (44, 606), (36, 700), (32, 800), (32, 1240), (0, 1410)], [(14, 455), (28, 500), (36, 560), (25, 620), (20, 700), (17, 800), (16, 1240), (0, 1345)], .0075, ACIER, [NUIT, BLEU, NUIT2, C('2f66ff'), BLEU2, C('4f8dff')], 5)
    G([(12, 415), (48, 436), (92, 446), (144, 458)], (26, 30, 24, 0), .006, .014); G([(60, 440), (50, 424), (40, 414), (52, 412)], (10, 14, 9, 0)) ; G([(82, 448), (62, 432), (56, 424), (57, 408)], (14, 14, 9, 0))
    G([(144, 458), (104, 470), (62, 482), (22, 520)], (0, 20, 26, 22), .006, .012); G([(50, 484), (64, 492), (76, 504)], (18, 14, 0)); G([(54, 490), (60, 520), (46, 512)], (14, 9, 0))
    G([(6, 380), (12, 398), (26, 420)], (0, 16, 20), .006, .012); G([(30, 500), (26, 530), (12, 560), (0, 596)], (22, 24, 20, 12), .005, .012); G([(26, 532), (36, 552), (36, 574)], (16, 12, 0)); G([(24, 570), (22, 610), (0, 680)], (0, 14, 8), .006, .006); G([(0, 590), (0, 640), (0, 710)], (22, 16, 0), .006, .010)
    pierre(D, 466, 42, 56, .020, OR, GEMME); ame(D, [(9, 392), (22, 425), (58, 446), (88, 458), (58, 474), (34, 505), (20, 560), (4, 590)], .009, NUIT); poignee(D, 250, 420, .0145, [C('1a1c3e'), C('262a5c')], OR); G([(0, 392), (18, 404), (24, 414)], (16, 14, 6), .012, .008); G([(0, 256), (18, 250), (22, 240)], (18, 18, 6), .012, .008); G([(0, 232), (22, 224), (36, 212)], (14, 16, 0), .008, .008); pierre(D, 194, 37, 60, .020, OR, GEMME); return D
def seconde():
    N_ = [C(c) for c in ('17131f', '2a2438', '4a4760', '8f8ba8', 'd4d2e2')]; D = Epee(); G = lambda pts, w, b=.004, h=.010, p=ACIER: corne(D, pts, w, b, h, p)
    lame(D, [(16, 470), (30, 540), (50, 606), (37, 680), (34, 770), (44, 806), (31, 850), (31, 1285), (0, 1410)], [(14, 470), (26, 540), (32, 610), (22, 690), (20, 770), (20, 810), (17, 860), (17, 1285), (0, 1350)], .0075, ACIER, [C('17131f'), C('2a1c56'), C('1d1730'), C('241a40'), C('17131f'), C('3a1f8a')], 9)
    G([(26, 446), (54, 450), (92, 474), (118, 506)], (26, 32, 24, 0), .006, .014); G([(118, 506), (84, 494), (52, 500), (22, 530)], (0, 16, 24, 20), .006, .012, N_); G([(46, 456), (66, 444), (72, 424), (66, 390)], (22, 24, 15, 0), .006, .012); G([(66, 436), (54, 434), (46, 418)], (16, 9, 0))
    G([(44, 506), (62, 512), (78, 530)], (18, 15, 0)); G([(36, 520), (50, 540), (54, 568)], (18, 14, 0), .005, .009, N_); G([(30, 520), (30, 560), (18, 600), (0, 650)], (20, 22, 18, 10), .005, .012); G([(0, 396), (14, 408), (28, 440)], (12, 16, 18), .006, .012); G([(0, 590), (0, 640), (0, 706)], (20, 15, 0), .006, .010); G([(26, 650), (18, 690), (0, 720)], (0, 10, 6), .008, .005)
    V_ = [C('4a1fc0'), C('7a3cff'), C('9a62ff'), C('b48bff'), C('d9c4ff')]; rng = np.random.default_rng(4); L_ = [np.array([(x * 13, 700 + i * 34 + rng.uniform(-8, 8)) for i, x in enumerate(rng.uniform(-1, 1, 18))]), np.array([(12, 760), (-3, 800), (6, 850), (-2, 880)]), np.array([(-13, 1010), (4, 1050), (12, 1110)])]
    for q in L_: P = np.array([pt(*p) for p in q]); D.deux(lambda host: barre(D, P, .0042, host, .0015, V_, .0072), False)
    pierre(D, 490, 38, 62, .020, ACIER, VIOLET); ame(D, [(9, 400), (24, 440), (58, 462), (84, 484), (54, 496), (34, 530), (20, 590), (4, 640)], .009, C('241a40')); poignee(D, 258, 425, .0145, [C('1b1626'), C('2c2540')], [C('4a4760'), C('6b6a80'), C('8f8ba8'), C('a9a6bd'), C('d4d2e2')]); G([(0, 268), (16, 254), (22, 234)], (18, 18, 0), .012, .008); G([(0, 246), (20, 232), (34, 226)], (12, 14, 0), .008, .008, N_); pierre(D, 198, 36, 62, .020, ACIER, VIOLET); return D
def main(f):
    P = [premiere().piece('Epee_astrale', None), seconde().piece('Epee_renegate', None)]; im = A.planches(P, 256); g = A.Glb(); g.j['nodes'].append(dict(name='Epees', children=[1, 2])); t = g.image(im); g.j['materials'].append(dict(name='Astre_Epee', pbrMetallicRoughness=dict(baseColorTexture=dict(index=t), metallicFactor=0, roughnessFactor=1)))
    for p in P:
        A.adoucir(p); at = dict(POSITION=g.acc(p.V.astype('<f4'), 'VEC3', 34962, bornes=True), NORMAL=g.acc(unit(p.N).astype('<f4'), 'VEC3', 34962), TEXCOORD_0=g.acc(p.uv2.astype('<f4'), 'VEC2', 34962)); g.j['meshes'].append(dict(name=p.nom, primitives=[dict(attributes=at, indices=g.acc(p.F.astype('<u4').ravel(), 'SCALAR', 34963), material=0)])); g.j['nodes'].append(dict(name=p.nom, mesh=len(g.j['meshes']) - 1)); print(p.nom, len(p.F), 'triangles', np.round(p.V.min(0), 3), np.round(p.V.max(0), 3))
    g.ecrire(f); return P
if __name__ == '__main__':
    P = main(os.path.join(ICI, 'epees.glb'))
    if len(sys.argv) > 1:
        from voir import rendre, planche
        planche([rendre([p], a, W=300, H=900, k=700, mid=(0, -.33, 0)) for p in P for a in (0, 50, 90)] + [rendre([p], a, W=420, H=900, k=2300, mid=(0, -.08, 0)) for p in P for a in (15,)], sys.argv[1])
