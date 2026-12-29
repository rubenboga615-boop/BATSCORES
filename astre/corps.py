"""Head, neck, shirt, coat body with sleeves, trousers, boots, hands. Everything that lies close on him."""
from base import *
import json, struct
# ---------- head, in the heights it is drawn at (millimetre places of the live face) ----------
_h = lambda y: np.interp(y, [1394, 1427, 1446, 1489, 1621], [1405, 1434.5, 1461, 1489, 1620.5])     # his height -> the height of the same thing on Suzu's head
_S = [[1.4050, .0013, .0663, .0636, .0650, 2.0], [1.4071, .0068, .0699, .0574, .0628, 2.05], [1.4116, .0145, .0723, .0440, .0520, 2.2], [1.4169, .0229, .0739, .0270, .0431, 2.4], [1.4241, .0330, .0760, .0047, .0369, 2.7], [1.4294, .0396, .0772, -.0096, .0333, 2.95], [1.4357, .0454, .0782, -.0239, .0288, 3.3],
      [1.4437, .0508, .0795, -.0390, .0230, 3.7], [1.4535, .0552, .0813, -.0551, .0145, 4.2], [1.4669, .0597, .0831, -.0703, .0020, 4.9], [1.4830, .0636, .0830, -.0801, -.0069, 5.8], [1.4937, .0654, .0835, -.0832, -.0096, 6.0], [1.5071, .0674, .0853, -.0850, -.0114, 5.5], [1.5250, .0692, .0871, -.0859, -.0114, 4.2],
      [1.5428, .0696, .0865, -.0846, -.0105, 3.2], [1.5607, .0679, .0824, -.0797, -.0087, 2.7], [1.5785, .0629, .0744, -.0721, -.0069, 2.4], [1.5919, .0563, .0645, -.0627, -.0051, 2.2], [1.6026, .0478, .0529, -.0520, -.0033, 2.1], [1.6116, .0371, .0391, -.0390, -.0024, 2.0], [1.6169, .0259, .0270, -.0274, -.0020, 2.0], [1.6192, .0170, .0177, -.0185, -.0015, 2.0], [1.6205, .0027, .0020, -.0051, -.0015, 2.0]]
_P = [[1.4223, .0756, .0130], [1.4259, .0786, .0140], [1.4294, .0816, .0150], [1.4330, .0819, .0150], [1.4351, .0831, .0150], [1.4384, .0868, .0140], [1.4410, .0879, .0130], [1.4446, .0878, .0120], [1.4500, .0909, .0105], [1.4553, .0962, .0102], [1.4598, .1000, .0098], [1.4614, .1006, .0096], [1.4634, .0988, .0092], [1.4660, .0964, .0089], [1.4714, .0920, .0083], [1.4776, .0880, .0076], [1.4839, .0850, .0070], [1.4900, .0838, .0066]]
_s, _p = table(_S), table(_P)
def crane(X, Y, Z):
    """his bare head, drawn place"""
    y = _h(np.asarray(Y) * 1000) / 1000; w, f, b, m, e = _s(y); jaw = step(1.478, 1.44, y); w = w * (1 + .07 * jaw) + .004 * step(1.420, 1.405, y); pr, br = _p(y); ax = np.abs(X)
    q = ax / br; f = f + np.where(q < 1, np.maximum(0, pr - f) * (1 - np.minimum(q, 1) ** 2) ** 2, 0) * step(.03, .05, Z) * ((y > 1.4223) & (y < 1.49))
    z = Z - m; d = np.where(z > 0, f - m, m - b); ee = np.where(z > 0, e, 2.); a, c = ax / w, np.abs(z) / np.maximum(d, 1e-4); l = (a ** ee + c ** ee) ** (1 / ee) + 1e-9
    o = np.maximum((l - 1) / np.maximum(l ** (1 - ee) * np.hypot(a ** (ee - 1) / w, c ** (ee - 1) / np.maximum(d, 1e-4)), 1e-6), -np.minimum(w, d)); over = np.maximum(np.maximum(1.394 - Y, Y - 1.621), 0); return np.where(over > 0, np.hypot(np.maximum(o, 0), over), o)
def oreille(X, Y, Z):
    ax = np.abs(X); u = ax - .0690; v = Y - 1.4790; w = Z + .0130; w2 = w + .22 * v; u2 = u + .50 * w2 - .10 * v
    shell = np.sqrt((v / .0305) ** 2 + (w2 / np.interp(v, [-.03, 0, .03], [.010, .0165, .0175])) ** 2 + (u2 / .0062) ** 2); d = (shell - 1) * .0062
    hol = np.sqrt(((v - .004) / .0205) ** 2 + ((w2 - .0015) / .0100) ** 2 + ((u2 - .0065) / .0062) ** 2); return smax(d, -(hol - 1) * .0062, .002)
def visage():
    V, F, N = solide(lambda X, Y, Z: np.minimum(crane(X, Y, Z), oreille(X, Y, Z)), (-.095, 1.385, -.105), (.095, 1.63, .115), .0021, 9000, .5)
    c = v3(0, 1.478, -.055); k = (.90 * step(.010, .040, V[:, 2]) * step(-.92, -.55, N[:, 1]))[:, None]; N = unit(N * (1 - k) + unit(V - c) * k)
    return V, F, N
# ---------- hands: hers, larger ----------
def mains():
    d = open(os.path.join(ICI, '..', 'web', 'dist', 'suzu.glb'), 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; T = {5126: '<f4', 5125: '<u4', 5123: '<u2'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = K[a['type']]; t = np.dtype(T[a['componentType']]); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0) or t.itemsize * c
        return np.stack([np.frombuffer(b[o + s * k:o + s * k + t.itemsize * c], t) for k in range(a['count'])])
    names = [j['nodes'][i]['name'] for i in j['skins'][0]['joints']]; m = next(p for x in j['meshes'] for p in x['primitives'] if j['materials'][p['material']]['name'] == 'Suzu_Torso'); A = m['attributes']
    P, Q, W, I = acc(A['POSITION']).astype(float), acc(A['JOINTS_0']), acc(A['WEIGHTS_0']).astype(float), acc(m['indices']).reshape(-1, 3).astype(int); h = np.array([any(q.startswith(s) for s in ('hand_', 'index', 'middle', 'ring_', 'pinky', 'thumb')) for q in names]); W /= W.sum(1, keepdims=True)
    k = ((W * h[Q]).sum(1) > .10)[I].all(1); F = I[k]; u = np.unique(F); r = np.full(len(P), -1); r[u] = np.arange(len(u)); P, Q, W, F = P[u], Q[u], W[u], r[F]
    # one vertex for each place
    _, first, inv = np.unique(np.round(P, 6), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); P, Q, W, F = P[first], Q[first], W[first], inv[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    hers = v3(.361, .944, -.038); s = np.sign(P[:, :1]); V = (P * np.c_[s, s * 0 + 1, s * 0 + 1] - hers) * MAIN + WRI; V[:, 0] *= s[:, 0]; w = {}
    for c in range(4):
        for q in np.unique(Q[:, c]): add(w, names[q], np.where(Q[:, c] == q, W[:, c], 0.))
    return V, F, w
# ---------- drawings laid on the clothes ----------
OUVRE_G = lambda y: np.interp(y, [1.17, 1.21, 1.30, 1.40, 1.47, 1.53], [-.103, -.101, -.092, -.079, -.075, -.062]); OUVRE_D = lambda y: np.interp(y, [1.17, 1.21, 1.30, 1.40, 1.47, 1.53], [.105, .103, .088, .069, .064, .058])
def dessin_devant():
    t = Toile(-.30, 1.10, .30, 1.66, 2400, BLANC)
    for q in ([(400, 500), (460, 560), (430, 700), (400, 690)], [(470, 380), (500, 460), (505, 640), (480, 600)], [(850, 480), (880, 560), (870, 700), (840, 640)]): t.plein([r1(*p) for p in q], BLANC2, .8)
    t.plein([r1(*p) for p in [(300, 170), (600, 100), (600, 420), (545, 500), (532, 478), (415, 262), (440, 240), (360, 184)]], NUIT); t.plein([r1(*p) for p in [(480, 200), (560, 180), (560, 470), (528, 380)]], NUIT2)
    t.plein([r1(*p) for p in [(760, 200), (830, 130), (980, 170), (925, 180), (880, 300), (790, 440), (772, 470), (760, 300)]], NUIT); t.plein([r1(*p) for p in [(300, 170), (440, 150), (470, 200), (380, 182)]], BLANC)
    t.plein([r1(*p) for p in [(870, 150), (1000, 180), (925, 178)]], BLANC)
    t.galon([r1(*p) for p in [(372, 186), (440, 250), (480, 340), (532, 472)]], .0085).galon([r1(*p) for p in [(372, 186), (450, 204), (538, 210)]], .0070).galon([r1(*p) for p in [(430, 236), (536, 208)]], .0050)
    t.galon([r1(*p) for p in [(920, 178), (872, 300), (812, 400), (782, 480)]], .0085).galon([r1(*p) for p in [(920, 178), (850, 190), (775, 206)]], .0070)
    for q in ([(455, 480), (470, 700)], [(845, 470), (838, 700)], [(500, 500), (488, 700)]): t.trait([r1(*p) for p in q], BLANC2 * .82, .0014)
    return t
def dessin_dos():
    t = Toile(-.30, 1.10, .30, 1.66, 2400, NOIR); L, R = [(120, 130), (185, 165), (318, 248), (312, 400), (298, 590)], [(660, 140), (610, 165), (482, 248), (488, 400), (502, 590)]
    t.plein([dos(*p) for p in L + [(100, 590), (60, 130)]], BLANC); t.plein([dos(*p) for p in R + [(720, 590), (740, 130)]], BLANC)
    t.plein([dos(*p) for p in [(60, 60), (260, 110), (120, 142), (60, 142)]], BLANC); t.plein([dos(*p) for p in [(740, 60), (530, 110), (670, 142), (740, 142)]], BLANC)
    for q in ([(250, 280), (300, 300), (290, 560), (260, 560), (285, 420)], [(520, 280), (560, 300), (540, 560), (510, 560)]): t.plein([dos(*p) for p in q], BLANC2, .85)
    t.plein([dos(*p) for p in [(258, 285), (300, 300), (312, 420), (370, 500), (330, 520), (275, 350)]], NUIT)
    for q in ([(400, 60), (400, 600)], [(330, 260), (372, 480)], [(470, 260), (430, 480)], [(250, 96), (550, 96)]): t.trait([dos(*p) for p in q], LIGNE, .0016)
    t.plein([dos(*p) for p in [(330, 90), (400, 130), (300, 170), (250, 130)]], NOIR2); t.plein([dos(*p) for p in [(420, 330), (470, 420), (430, 590), (405, 590)]], NOIR2)
    t.galon([dos(*p) for p in L], .0085).galon([dos(*p) for p in R], .0085).galon([dos(*p) for p in [(260, 118), (300, 170), (302, 205)]], .0035).galon([dos(*p) for p in [(530, 118), (505, 165), (500, 205)]], .0035); return t
def dessin_chemise():
    t = Toile(-.15, 1.10, .15, 1.66, 2600, NOIR)
    for q in ([(560, 200), (620, 320), (600, 520), (560, 420)], [(690, 220), (745, 320), (735, 560), (700, 430)], [(600, 560), (640, 700), (570, 700)], [(670, 560), (740, 700), (690, 700)]): t.plein([r1(*p) for p in q], NOIR2, .85)
    t.plein([r1(*p) for p in [(748, 180), (830, 180), (850, 720), (745, 720)]], BLEU); t.plein([r1(*p) for p in [(748, 400), (790, 460), (775, 720), (750, 720)]], BLEU2)
    b = [(520, 236), (560, 262), (775, 408), (790, 500), (752, 462), (540, 322), (510, 310)]; t.plein([r1(*p) for p in b], BLEU); t.plein([r1(*p) for p in [(540, 300), (770, 450), (780, 486), (540, 324)]], BLEU2)
    t.trait([r1(*p) for p in [(520, 236), (560, 262), (775, 408)]], LIGNE, .0016).trait([r1(*p) for p in [(510, 306), (540, 322), (752, 462), (790, 500)]], LIGNE, .0016); t.trait([r1(*p) for p in [(545, 272), (772, 422)]], BLEU * 1.25, .0012); t.trait([r1(748, 460), r1(746, 720)], LIGNE, .0018)
    for q in ([(647, 130), (650, 300)], [(655, 430), (655, 760)]): t.trait([r1(*p) for p in q], OR[1], .0026)
    for q in ([(585, 130), (600, 300)], [(560, 350), (570, 560), (555, 700)], [(735, 480), (725, 700)], [(610, 180), (560, 215)], [(690, 180), (745, 215)]): t.trait([r1(*p) for p in q], LIGNE, .0014)
    t.trait([r1(580, 60), r1(632, 85), r1(622, 150)], NOIR2 * 1.25, .0016).trait([r1(715, 60), r1(668, 85), r1(676, 150)], NOIR2 * 1.25, .0016); return t
def dessin_jambes():
    """one leg seen from the front, his right one as drawn, laid on both"""
    t = Toile(-.32, .15, 0.02, 1.25, 1500, NOIR); q = lambda L: [r2(*p) for p in L]; k = lambda L: [r2(x, 712 + (y - 712) * .9) for x, y in L]
    for a in ([(560, 0), (600, 60), (560, 160), (520, 120)], [(420, 260), (470, 380), (430, 470), (415, 360)], [(545, 260), (600, 200), (590, 430), (555, 440)], [(500, 800), (560, 850), (545, 1000), (470, 1010)], [(395, 800), (440, 880), (420, 1000), (395, 960)]): t.plein(q(a), NOIR2, .9)
    t.plein(q([(488, 455), (425, 590), (412, 660), (458, 760), (462, 845), (570, 690), (575, 640), (545, 580)]), NOIR * .82)
    for a in ([(495, 0), (495, 450)], [(495, 250), (425, 440), (415, 600)], [(488, 455), (580, 655)], [(488, 455), (412, 650), (460, 845)], [(580, 655), (460, 845)], [(460, 845), (445, 1000)], [(400, 740), (460, 850)]): t.trait(q(a), LIGNE, .0024)
    return t
def dessin_flanc():
    t = Toile(-.2, .15, .2, 1.25, 1200, NOIR); t.plein([(-.06, 1.0), (-.01, .8), (-.03, .62), (-.07, .7)], NOIR2, .8); t.plein([(-.07, .55), (-.02, .45), (-.05, .32), (-.09, .4)], NOIR2, .8); t.trait([(.005, 1.25), (0, .62), (-.02, .15)], LIGNE, .0028); return t

GROS = lambda d, X: np.where(X < 0, np.interp(d, [0, .1, .13, .16, .20, .25, .27, .28], [.012, .014, .015, .022, .020, .024, .017, .0]), np.interp(d, [0, .1, .16, .20, .235, .25, .265, .28, .30], [.012, .013, .013, .012, .013, .019, .019, .010, .008])) + .0016 * np.sin(d * 150) * step(.10, .14, d) * step(.27, .25, d)
def manteau(X, Y, Z): return corps(X, Y, Z, lambda d, x: GROS(d, x) - .010) - .010
def pants(X, Y, Z):
    fold = .0022 * np.sin(Y * 95 + 2.5 * np.sin(X * 40)) * (step(.42, .36, Y) + .6 * step(.50, .56, Y) * step(.60, .56, Y)); L = jambe(X, Y, Z) - fold; h = np.maximum(section(X, Y, Z, TRONC, 2.4) - .004, 1.045 - Y); return np.maximum(np.maximum(smin(L, h, .030), Y - 1.212), .275 - Y)
def tige(X, Y, Z): return section(np.abs(X), Y, Z, [[.12, .043, .050, .050, -.034, .082], [.17, .042, .047, .047, -.032, .082], [.22, .044, .048, .050, -.029, .082], [.28, .050, .053, .056, -.025, .082], [.33, .057, .060, .063, -.021, .082], [.375, .064, .067, .069, -.018, .082]], 2.2)
def pieces():
    R = []
    # ---- the coat, open in front, with its sleeves
    def coat(X, Y, Z):
        o = manteau(X, Y, Z); i = corps(X, Y, Z) - .0035; r, down = bras(X, Y, Z); d = smax(o, -i, .002); gl, dr = OUVRE_G(Y), OUVRE_D(Y); trou = np.maximum(np.maximum(gl - X, X - dr), .0 - Z); d = np.maximum(d, -trou); d = np.maximum(d, 1.172 - Y); d = np.maximum(d, Y - 1.562 - .06 * step(.075, .105, np.abs(X))); arm = (r < .10) & (down > .20); return np.maximum(d, np.where(arm, down - .292, -1))
    V, F, N = solide(coat, (-.36, 1.16, -.15), (.36, 1.61, .16), .0030, 11000); D, B = dessin_devant(), dessin_dos()
    inside = corps(*V.T) < .0062; k = ~(inside[F].all(1) & (np.abs(V[F].mean(1)[:, 0] - (OUVRE_D(V[F].mean(1)[:, 1]) + OUVRE_G(V[F].mean(1)[:, 1])) / 2) > .11)); V, F, N = garder(V, F, N, k)
    def peint(P, n):
        X, Y, Z = P.T; r, d = bras(X, Y, Z); c = np.where((n[:, 2:] + .10 * 0 > .0), D.lire(X, Y), B.lire(X, Y)); inn = corps(X, Y, Z) < .0058; c[inn] = BLEU2
        core = section(X, Y, Z, TRONC, 2.4); s = (np.abs(X) > .150 - .02 * step(1.5, 1.3, Y)) & (r - BRAS(d)[0] < core + .004) | (d > .06) & (r < .085); sm = r - BRAS(d)[0] - core - .004; q = X < 0
        a = np.where(q[:, None], NOIR, NOIR); ang = np.arctan2(Z - SHO[2], (np.abs(X) - SHO[0]) * .866 + (Y - SHO[1]) * .5); f = np.cos(d * 62 + 2.2 * np.sin(ang + .5) + .8 * np.sin(2 * ang)) * (.55 + .45 * np.cos(ang * 1.5 + 1)); a = peindre(a, bord(.52 - f, .06) * .8, NOIR2)
        w = np.where((f > .50)[:, None], BLANC2, BLANC); a = np.where((q & (d > .118))[:, None], w, a); a = np.where((q & (np.abs(d - .1195) < .0013))[:, None], OR[1], a)
        a = np.where((q & (d > .254))[:, None], OR[2], a); a = np.where((q & (np.abs(d - .254) < .0012))[:, None], LIGNE, a); a = np.where((q & (d > .262) & (d < .268))[:, None], OR[3], a); a = np.where((q & (d > .276))[:, None], NOIR, a)
        g = ~q; v = d + .012 * np.cos(ang - .6)
        for m, col in ((np.abs(d - .108) < .013, NOIR * .72), (np.abs(d - .143) < .011, NUIT), (np.abs(d - .1335) < .0016, BLEU), (np.abs(d - .1525) < .0016, BLEU), (np.abs(np.abs(d - .108) - .013) < .0010, LIGNE), (np.abs(np.abs(d - .143) - .012) < .0010, LIGNE), (np.abs(v - .250) < .017, BLEU), ((v > .252) & (v < .267) & (np.sin(ang * 3) > .2), BLEU2), (np.abs(np.abs(v - .250) - .017) < .0011, LIGNE)): a = np.where((g & m)[:, None], col, a)
        c = np.where(s[:, None], a, c); return np.where(((np.abs(sm) < .0016) & (d < .11) & ~inn & (np.abs(X) > .135))[:, None], LIGNE, c)
    R.append(Piece('manteau', V, F, chair, peint, N=N))
    # ---- shirt with its high collar, only what is seen
    def shirt(X, Y, Z):
        d = tronc(X, Y, Z) - .0012; col = tronc(X, Y, Z) - .0075; top = 1.6040 - .010 * step(.03, -.05, Z) - .012 * step(.045, .0, np.abs(X)) * step(0, .03, Z); cut = np.maximum(col, np.maximum(Y - top, 1.538 + .02 * step(.0, .06, Z) * 0 - Y)); notch = np.maximum(np.abs(X) - .0055 - .30 * np.maximum(0, Y - 1.575), 1.570 - Y); cut = np.maximum(cut, -np.where(Z > 0, notch, 1)); d = np.maximum(d, Y - 1.56); d = np.minimum(d, cut); return np.maximum(d, 1.165 - Y)
    V, F, N = solide(shirt, (-.21, 1.155, -.14), (.21, 1.62, .15), .0026, 6000, .5); m = V[F].mean(1); k = ((m[:, 0] > OUVRE_G(m[:, 1]) - .035) & (m[:, 0] < OUVRE_D(m[:, 1]) + .035) & (m[:, 2] > 0)) | (m[:, 1] > 1.525); k &= m[:, 1] > 1.168; V, F, N = garder(V, F, N, k); T = dessin_chemise()
    R.append(Piece('chemise', V, F, chair, lambda P, n: np.where((n[:, 2:] > -.05) & (P[:, 2:] > -.01), T.lire(P[:, 0], P[:, 1]), NOIR), N=N))
    # ---- neck
    V, F, N = solide(lambda X, Y, Z: np.maximum(np.maximum(seg(X, Y, Z, v3(0, 1.50, -.032), v3(0, 1.69, .002))[0] - .0475, 1.555 - Y), Y - 1.685), (-.06, 1.545, -.10), (.06, 1.70, .07), .003, 700); k = np.abs(N[F].mean(1)[:, 1]) < .75; V, F, N = garder(V, F, N, k)
    R.append(Piece('cou', V, F, chair, lambda P, n: np.where((P[:, 1:2] > 1.580) , PEAU2, PEAU), N=N))
    # ---- trousers
    V, F, N = solide(pants, (-.20, .262, -.13), (.20, 1.225, .14), .0033, 8000); k = np.abs(N[F].mean(1)[:, 1]) < .93; k |= (lambda y: (y > .30) & (y < 1.19))(V[F].mean(1)[:, 1]); V, F, N = garder(V, F, N, k); A, S = dessin_jambes(), dessin_flanc(); zip_ = Toile(-.06, 1.0, .06, 1.25, 1500, NOIR).trait([(0, 1.2), (0, 1.03)], LIGNE, .002).trait([(.018, 1.2), (.018, 1.09), (.0, 1.075)], LIGNE, .0016)
    def peint(P, n):
        X, Y, Z = P.T; ax = np.abs(X); shift = np.interp(Y, [.12, .60, 1.06], [.174 - .082, .117 - .088, .098 - .095]); fr = A.lire(-ax - shift, Y); si = S.lire(Z, Y); back = np.broadcast_to(NOIR, fr.shape).copy(); back = np.where((np.abs(ax - .09) < .0011)[:, None], LIGNE, back)
        c = np.where(n[:, 2:] > .45, fr, np.where(n[:, 2:] < -.55, back, si)); m = (ax < .055) & (Y > 1.03) & (n[:, 2] > .4); c[m] = zip_.lire(X[m], Y[m]); return np.where(((Z > 0) & (n[:, 2] > .3) & (Y > 1.0) & (np.abs(ax - .05 - .55 * (Y - 1.0)) < .0010) & (Y < 1.12))[:, None], LIGNE, c)
    R.append(Piece('pantalon', V, F, cuisses, peint, N=N, dens=.8))
    # ---- boots
    CX = .082; SIL = [(-.083, .034), (-.088, .07), (-.082, .115), (-.078, .20), (.018, .20), (.026, .135), (.055, .100), (.095, .073), (.135, .055), (.165, .042), (.181, .029), (.175, .021), (.12, .017), (.03, .030), (-.03, .034)]; SOL = [(-.091, 0), (-.091, .036), (-.03, .037), (.03, .030), (.12, .018), (.183, .021), (.185, .012), (.176, .0), (.06, .0), (.035, .012), (-.012, .014), (-.016, 0)]
    TOP = [(-.090, 0), (-.080, .024), (-.055, .033), (-.02, .032), (.03, .035), (.075, .045), (.105, .046), (.14, .037), (.170, .019), (.188, .0)]; OUT = [(z, w) for z, w in TOP] + [(z, -w * .9) for z, w in TOP[::-1][1:-1]]
    def pied(X, Y, Z): x = np.abs(X) - CX; pl = poly(Z, x, OUT); return smax(poly(Z, Y, SIL), pl, .030), smax(poly(Z, Y, SOL), pl - .0015, .004)
    TIGE = [[.12, .043, .050, .050, -.034, CX], [.17, .042, .047, .047, -.032, CX], [.22, .044, .048, .050, -.029, CX], [.28, .050, .053, .056, -.025, CX], [.33, .057, .060, .063, -.021, CX], [.375, .064, .067, .069, -.018, CX]]
    def boot(X, Y, Z):
        a, b = pied(X, Y, Z); ax = np.abs(X); wr = .0030 * np.exp(-((Y - .150) / .010) ** 2) + .0026 * np.exp(-((Y - .182) / .009) ** 2) - .0014 * np.exp(-((Y - .166) / .006) ** 2); st = section(ax, Y, Z, TIGE, 2.2) - wr; z = Z + .021; top = .352 + .030 * np.maximum(0, z / .06) - .010 * np.abs(ax - CX) / .05; inn = section(ax, Y, Z, [[r[0]] + [q - .005 for q in r[1:4]] + r[4:] for r in TIGE], 2.2)
        st = np.maximum(np.maximum(st, Y - top), .10 - Y); d = smin(a, st, .022); d = np.maximum(d, -np.maximum(inn, .30 - Y)); return np.minimum(d, b)
    V, F, N = solide(boot, (.015, -.008, -.105), (.155, .40, .20), .0026, 4600, .5); V2 = V * [-1, 1, 1]; N2 = N * [-1, 1, 1]
    def peint(P, n):
        X, Y, Z = P.T; ax = np.abs(X); x = (ax - CX); a, b = pied(X, Y, Z); c = np.broadcast_to(NOIR, P.shape).copy(); ins = section(ax, Y, Z, TIGE, 2.2); f = np.cos(Y * 95 + 2 * np.sin(np.arctan2(x, Z + .03) * 1.5)); c = peindre(c, bord(.72 - f, .06) * .8 * (Y > .12), NOIR2)
        z = Z + .021; top = .352 + .030 * np.maximum(0, z / .06) - .010 * np.abs(x) / .05; cuff = top - Y; V_ = .046 + .034 * np.abs(np.arctan2(x, z)) / np.pi * 2 * (np.abs(np.arctan2(x, z)) < np.pi / 2) + .034 * (2 - np.abs(np.arctan2(x, z)) / np.pi * 2) * (np.abs(np.arctan2(x, z)) >= np.pi / 2); c = np.where((cuff < V_)[:, None], np.where((cuff < .012)[:, None], NOIR, BLEU2), c); c = np.where((np.abs(cuff - V_) < .0014)[:, None], LIGNE, c); c = np.where((np.abs(cuff - .012) < .0010)[:, None], LIGNE, c)
        s = np.abs(Y - .243 - .15 * x * 0) ; c = np.where((s < .013)[:, None], NOIR * .75, c); c = np.where((np.abs(s - .013) < .0011)[:, None], LIGNE, c); c = np.where(((s < .013) & (np.abs(x - .035) < .008) & (Z > -.03))[:, None], OR[2], c)
        # blue ribbon crossing over the instep, gold down the shaft
        rib = np.abs(Y - .135 + .9 * np.abs(x) - .30 * np.maximum(0, Z - .0) * 0); m = (rib < .0065) & (Z > -.06) & (Y > .07); c = np.where(m[:, None], BLEU, c); c = np.where(((np.abs(rib - .0065) < .0010) & (Z > -.06) & (Y > .07))[:, None], LIGNE, c)
        fr = (n[:, 2] > .15) & (Y > .19) & (np.abs(x) < .0030) & (cuff > .05); c = np.where(fr[:, None], OR[2], c)
        # gold lines of the shoe: down either side of the instep, and round the heel
        g = np.abs(np.abs(x) - np.interp(Z, [.0, .05, .10, .13], [.013, .022, .034, .046])) < .0026; g &= (Z > .015) & (Z < .125) & (n[:, 1] > .1) & (Y < .13); h = np.abs(Y - np.interp(Z, [-.09, -.05, .0, .03, .06], [.082, .080, .062, .044, .034])) < .0032; h &= (Z < .058) & (Y > .036); c = np.where((g | h)[:, None], OR[2], c); e = (np.abs(np.abs(Y - np.interp(Z, [-.09, -.05, .0, .03, .06], [.082, .080, .062, .044, .034])) - .0038) < .0008) & (Z < .058) & (Y > .036); c = np.where(e[:, None], LIGNE, c)
        so = b < a - .0002; so &= Y < .040; c = np.where(so[:, None], OR[2], c); c = np.where((so & (Y < np.where(Z < 0, .010, .0045)))[:, None], LIGNE, c); c = np.where((so & (Z < -.02) & (Y > .012) & (Y < .026) & (Z > -.082))[:, None], NUIT, c); c = np.where((so & (Y > np.interp(Z, [-.09, .03, .12, .19], [.0325, .028, .0165, .020])) )[:, None], OR[3], c); return np.where((ins < -.0042)[:, None] & (Y > .30)[:, None], NUIT, c)
    R += [Piece('botte_l', V, F, cuisses, peint, N=N), Piece('botte_r', V2, F[:, ::-1], cuisses, peint, N=N2)]
    # ---- hands in gloves without fingertips
    V, F, w = mains(); ax = np.abs(V[:, 0]); down = (np.stack([ax, V[:, 1], V[:, 2]], 1) - WRI) @ DIR
    def peint(P, n):
        ax = np.abs(P[:, 0]); L = np.stack([ax, P[:, 1], P[:, 2]], 1); T, D = _doigts(); d, i = T.query(L); along = D[i]; c = np.broadcast_to(NOIR, P.shape).copy(); c = np.where((along > 1.02)[:, None], PEAU, c); c = np.where((np.abs(along - 1.0) < .06)[:, None], LIGNE, c); return np.where(((along > 1.02) & (n[:, 1] < -.5))[:, None], PEAU2, c)
    p = Piece('mains', V, F, None, peint, dens=1.3); p.poids = w; R.append(p); return R
_D = None
def _doigts():
    """dots along each finger, 1 where its first phalanx ends"""
    global _D
    if _D is None:
        H = v3(.361, .944, -.038); f = lambda *a: (v3(*a) - H) * MAIN + WRI
        K = [[f(.361, .944, -.038), f(.393, .889, -.018), f(.397, .854, -.018), f(.392, .834, -.018), f(.383, .816, -.017)], [f(.361, .944, -.038), f(.396, .887, -.031), f(.395, .849, -.031), f(.383, .828, -.031), f(.368, .814, -.030)], [f(.361, .944, -.038), f(.388, .894, -.057), f(.382, .867, -.055), f(.368, .856, -.054), f(.352, .852, -.052)], [f(.361, .944, -.038), f(.394, .890, -.045), f(.388, .855, -.044), f(.373, .838, -.042), f(.355, .829, -.041)], [f(.361, .944, -.038), f(.362, .931, -.026), f(.363, .895, -.017), f(.369, .871, -.016), f(.377, .853, -.018)]]
        P, S = [], []
        for k in K:
            for i in range(4):
                for t in np.linspace(0, 1, 40, endpoint=False): P.append(mix(k[i], k[i + 1], t)); S.append(np.interp(i + t, [0, 1, 1.75, 4], [0, .3, 1, 3]))
        _D = cKDTree(np.array(P)), np.array(S)
    return _D
