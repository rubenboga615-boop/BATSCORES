"""Cuts with the swords, made here by hand: where the fist goes, where the blade points, which way its edge looks. The arms are solved from that, legs and hips are those of the punches."""
from base import *
from scipy.spatial.transform import Rotation as Rot
from scipy.interpolate import PchipInterpolator as I
# time, fist from the shoulder (out, up, forward), blade (out, up, forward), edge
TAILLE_ = [(0, (.10, -.42, .10), (.15, -.45, .88), (.2, .5, .8)), (.17, (.20, .16, -.10), (.25, .62, -.74), (.1, .75, .65)), (.25, (.13, .20, .36), (.05, .80, .60), (-.1, -.6, .8)), (.30, (-.08, -.03, .47), (-.12, .05, .99), (-.55, -.83, .0)), (.36, (-.27, -.26, .32), (-.62, -.52, .58), (-.55, -.5, -.67)), (.46, (-.33, -.33, .20), (-.80, -.50, .20), (-.3, -.45, -.84)), (.58, (-.30, -.34, .20), (-.72, -.55, .40), (-.4, -.35, -.84)), (.86, (.10, -.42, .10), (.15, -.45, .88), (.2, .5, .8))]
GARDE = [(0, (.14, -.44, .02), (.25, -.50, .83), (.2, .6, .7)), (.2, (.20, -.38, -.12), (.45, -.45, .77), (.2, .6, .7)), (.45, (.24, -.34, -.16), (.6, -.4, .69), (.2, .6, .7)), (.86, (.14, -.44, .02), (.25, -.50, .83), (.2, .6, .7))]
LARGE = [(0, (.10, -.42, .10), (.15, -.45, .88), (.2, .5, .8)), (.20, (-.24, .02, .22), (-.55, .70, -.45), (.4, .3, .86)), (.28, (-.04, -.02, .46), (-.25, .25, .94), (.95, -.1, .28)), (.34, (.22, -.08, .38), (.62, -.02, .78), (.75, -.2, -.6)), (.42, (.42, -.16, .10), (.95, -.18, -.2), (-.1, -.3, -.95)), (.58, (.40, -.20, .06), (.93, -.25, -.1), (-.1, -.3, -.95)), (.90, (.10, -.42, .10), (.15, -.45, .88), (.2, .5, .8))]
# time, foot ahead, foot off the ground; then hips down and ahead
AVANCE = [(0, 0, 0), (.13, .12, .055), (.24, .34, 0), (.60, .34, 0), (.74, .15, .045), (.86, 0, 0)]; APPUI = [(0, 0, 0), (.10, 0, 0), (.24, -.16, 0), (.60, -.16, 0), (.74, -.05, .02), (.86, 0, 0)]; HANCHES = [(0, 0, 0), (.12, -.03, -.03), (.28, -.105, .13), (.55, -.10, .12), (.86, 0, 0)]
def ajouter(g, B, j0, acc0):
    N = j0['nodes']; ix = {b['nom']: i for i, b in enumerate(B)}; par = [ix.get(b['par'], -1) for b in B]; L0 = [Rot.from_matrix((B[p]['R'].T if p >= 0 else np.eye(3)) @ b['R']) for b, p in zip(B, par)]
    order = []; [order.append(i) for i in range(len(B)) if par[i] < 0]
    while len(order) < len(B): order += [i for i in range(len(B)) if i not in order and par[i] in order]
    def corps(nom):
        a = next(a for a in j0['animations'] if a['name'] == nom); R, T = {}, {}
        for c in a['channels']:
            n = N[c['target']['node']].get('name'); p = c['target']['path']
            if n not in ix or p == 'scale' or (p == 'translation' and n != 'pelvis'): continue
            s = a['samplers'][c['sampler']]; t, q = acc0(s['input'])[:, 0], acc0(s['output']); (R if p == 'rotation' else T)[n] = (t, q)
        return R, T
    from scipy.spatial.transform import Slerp
    def lire(R, n, t):
        k, q = R[n]
        return Rot.from_quat(q[0]) if len(k) == 1 else Slerp(k, Rot.from_quat(q))(np.clip(t, k[0], k[-1]))
    k_ = (J['thigh_l'][1] - J['foot_l'][1]) / (.905 - .122)
    def clip(nom, base, droite, gauche, torsion, devant, vite=1.0, dt=1 / 60):
        R, T = corps(base); fin = max(droite[-1][0], gauche[-1][0]); lb = max(R['pelvis'][0]); ts = np.arange(0, fin + dt / 2, dt); out = {b['nom']: [] for b in B if b['src'] is not None}; pel = []
        for t in ts:
            tb = min(t * vite, lb); loc = [lire(R, b['nom'], tb) if b['nom'] in R else L0[i] for i, b in enumerate(B)]; pos = [b['t'] for b in B]; pos = list(pos)
            if 'pelvis' in T: b = B[ix['pelvis']]; q = T['pelvis']; pos[ix['pelvis']] = b['t'] + (np.array([np.interp(tb, q[0], q[1][:, c]) for c in range(3)]) - b['loc']) * k_
            def monde():
                G, P = [None] * len(B), [None] * len(B)
                for i in order:
                    p = par[i]
                    if p < 0: G[i], P[i] = loc[i], np.array(pos[i])
                    else: G[i] = G[p] * loc[i]; P[i] = P[p] + G[p].apply(pos[i])
                return G, P
            w_ = I([q[0] for q in HANCHES], [q[1:] for q in HANCHES])(t); G0, P0 = monde(); pos[ix['pelvis']] = np.array(pos[ix['pelvis']]) + G0[ix['root']].inv().apply([0, *w_]); G, P = monde()
            for c, s in (('l', 1), ('r', -1)):
                th, ca, fo = (ix[n + c] for n in ('thigh_', 'calf_', 'foot_')); K_ = AVANCE if c == devant else APPUI; f = I([q[0] for q in K_], [q[1:] for q in K_])(t); H = P0[fo] + [s * .02 * abs(f[0]) / .16, f[1], f[0]]; A = P[th]; l1, l2 = np.linalg.norm(P[ca] - A), np.linalg.norm(P[fo] - P[ca]); v = H - A; d = min(np.linalg.norm(v), (l1 + l2) * .995); v = unit(v); x = (l1 ** 2 - l2 ** 2 + d ** 2) / (2 * d); pole = np.array([s * .22, 0, 1.]); pole = unit(pole - v * (pole @ v)); pied = Rot.from_euler('x', (14 if c != devant else 0) * min(1, -min(f[0], 0) / .16), degrees=True) * G0[fo]
                for i, e_, but in ((th, ca, A + v * x + pole * np.sqrt(max(l1 ** 2 - x ** 2, 0))), (ca, fo, A + v * d)): r, _ = Rot.align_vectors([unit(but - P[i])], [unit(P[e_] - P[i])]); loc[i] = G[par[i]].inv() * r * G[i]; G, P = monde()
                loc[fo] = G[ca].inv() * pied; G, P = monde()
            sp = [n for n in ('spine_01', 'spine_02', 'spine_03') if n in ix]; w = np.interp(t, *zip(*torsion))
            G, P = monde()
            for n in sp: i = ix[n]; tour = Rot.from_euler('y', w / len(sp), degrees=True); loc[i] = G[par[i]].inv() * tour * G[par[i]] * loc[i]; G, P = monde()
            face = Rot.from_euler('y', w * .55, degrees=True)
            for c, s, keys in (('l', 1, gauche), ('r', -1, droite)):
                kt = [q[0] for q in keys]; f = [I(kt, np.array([q[m] for q in keys], float) * [s, 1, 1])(t) for m in (1, 2, 3)]; f = [face.apply(q) for q in f]
                u, e, h, a = (ix[n + c] for n in ('upperarm_', 'lowerarm_', 'hand_', 'arme_')); A = P[u]; l1, l2 = np.linalg.norm(P[e] - P[u]), np.linalg.norm(P[h] - P[e]); v = f[0]; d = np.clip(np.linalg.norm(v), .12, (l1 + l2) * .985); v = unit(v)
                x = (l1 ** 2 - l2 ** 2 + d ** 2) / (2 * d); pole = face.apply(np.array([s * .75, -.75, -.45])); pole = unit(pole - v * (pole @ v)); E = A + v * x + pole * np.sqrt(max(l1 ** 2 - x ** 2, 0)); H = A + v * d
                def viser(i, enfant, but):
                    nonlocal G, P
                    r, _ = Rot.align_vectors([unit(but - P[i])], [unit(P[enfant] - P[i])]); loc[i] = G[par[i]].inv() * r * G[i]; G, P = monde()
                viser(u, e, E); viser(e, h, H)
                y = -unit(f[1]); xx = unit(f[2] - y * (f[2] @ y)); M = Rot.from_matrix(np.stack([xx, y, np.cross(xx, y)], 1)); but = M * L0[a].inv()
                # half of the hand's turn about the arm is taken by the forearm
                ax = unit(P[h] - P[e]); r = (but * (G[e] * L0[h]).inv()).as_rotvec(); tw = np.clip(r @ ax, -2.2, 2.2); loc[e] = G[par[e]].inv() * Rot.from_rotvec(ax * tw * .55) * G[e]; G, P = monde(); loc[h] = G[e].inv() * but; G, P = monde()
            for n in out: out[n].append(loc[ix[n]].as_quat())
            pel.append(pos[ix['pelvis']])
        ti = g.acc(ts.astype('<f4'), 'SCALAR', bornes=True); d = dict(name=nom, samplers=[], channels=[])
        for n, q in out.items():
            q = np.array(q); [q.__setitem__(i, -q[i]) for i in range(1, len(q)) if q[i] @ q[i - 1] < 0]; d['samplers'].append(dict(input=ti, output=g.acc(np.round(q * 32767).astype('<i2'), 'VEC4', norm=True), interpolation='LINEAR')); d['channels'].append(dict(sampler=len(d['samplers']) - 1, target=dict(node=B[ix[n]]['i'], path='rotation')))
        d['samplers'].append(dict(input=ti, output=g.acc(np.array(pel).astype('<f4'), 'VEC3'), interpolation='LINEAR')); d['channels'].append(dict(sampler=len(d['samplers']) - 1, target=dict(node=B[ix['pelvis']]['i'], path='translation'))); g.j['animations'].append(d)
    clip('Slash_1', 'Punch_Right', TAILLE_, GARDE, [(0, 0), (.17, -26), (.36, 24), (.55, 22), (.86, 0)], 'l'); clip('Slash_2', 'Punch_Left', GARDE, TAILLE_, [(0, 0), (.17, 26), (.36, -24), (.55, -22), (.86, 0)], 'r'); clip('Slash_3', 'Punch_Right', LARGE, LARGE, [(0, 0), (.2, -8), (.5, 8), (.9, 0)], 'l')
