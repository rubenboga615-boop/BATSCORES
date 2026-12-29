"""Bones, weights, pictures and clips into one GLB. `python3 assembler.py [out.glb]`"""
from base import *
import json, struct, hashlib, xatlas, corps, habits, cheveux
from scipy.spatial.transform import Rotation as Rot
from scipy import ndimage as ni
def lire_suzu():
    d = open(os.path.join(ICI, '..', 'web', 'dist', 'suzu.glb'), 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; T = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5122: '<i2'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = K[a['type']]; t = np.dtype(T[a['componentType']]); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0) or t.itemsize * c
        r = np.frombuffer(b[o:o + s * (a['count'] - 1) + t.itemsize * c].ljust(s * a['count'], b'\0'), np.uint8).reshape(a['count'], s)[:, :t.itemsize * c].copy().view(t).reshape(-1, c).astype(float); return r / 32767 if a.get('normalized') else r
    return j, acc
# ---------- skeleton ----------
def squelette():
    j, acc = lire_suzu(); N = j['nodes']; par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; name = lambda i: N[i].get('name')
    keep = [i for i in j['skins'][0]['joints'] if name(i) in J or name(i)[:-1] + 'l' in J or name(i) == 'root' or any(name(i).startswith(s) for s in ('index_', 'middle_', 'ring_', 'pinky_', 'thumb_'))]
    def glob(i):
        m = np.eye(4); m[:3, :3] = Rot.from_quat(N[i].get('rotation', [0, 0, 0, 1])).as_matrix(); m[:3, 3] = N[i].get('translation', [0, 0, 0]); return glob(par[i]) @ m if i in par else m
    G = {name(i): glob(i) for i in keep}; hers = {k: g[:3, 3] for k, g in G.items()}; B = []
    for i in keep:
        n = name(i); s = 1 if not n.endswith('_r') else -1; base_ = n[:-1] + 'l' if s < 0 else n
        if n == 'root': p = hers[n] * 0
        elif base_ in J: p = J[base_] * [s, 1, 1]
        else: c = n[-1]; p = (hers[n] - hers['hand_' + c]) * MAIN + WRI * [s, 1, 1]
        B.append(dict(nom=n, par=name(par[i]) if name(par[i]) in G else None, R=G[n][:3, :3], p=p, src=i, loc=N[i].get('translation', [0, 0, 0])))
    for c, (parent, pts) in habits.CHAINES.items():
        for k, q in enumerate(pts): B.append(dict(nom=f'{c}_{k}', par=parent if k == 0 else f'{c}_{k - 1}', R=np.eye(3), p=np.array(q), src=None))
    # where he holds a sword: pommel past the little finger, edge the way the fist goes
    D = {b['nom']: b['p'] for b in B}
    for c, s in (('l', 1), ('r', -1)):
        a, b = D['index_01_' + c], D['pinky_01_' + c]; m = (a + b + D['middle_01_' + c] + D['ring_01_' + c]) / 4; x = unit(m - D['hand_' + c]); y = unit((b - a) - x * ((b - a) @ x)); z = np.cross(x, y); palm = z if z[0] * s < 0 else -z; B.append(dict(nom='arme_' + c, par='hand_' + c, R=np.stack([x, y, z], 1), p=m - x * .012 + palm * .030, src=None))
    return j, acc, B
# ---------- pictures ----------
def atlas(P, taille):
    at = xatlas.Atlas()
    for p in P: at.add_mesh((p.V * p.dens).astype(np.float32), p.F.astype(np.uint32), p.N.astype(np.float32))
    c = xatlas.ChartOptions(); c.max_iterations = 2; c.normal_deviation_weight = 1.0; c.max_cost = 8; o = xatlas.PackOptions(); o.resolution = taille; o.padding = 4; o.bilinear = True; o.create_image = False; at.generate(c, o); W, H = at.width, at.height; S = max(W, H); im = np.zeros((taille, taille, 3), np.float32); plein = np.zeros((taille, taille), bool)
    for i, p in enumerate(P):
        m, ix, uv = at[i]; uv = uv * [W, H] / S; p.m, p.f2, p.uv2 = m, ix.astype(int), uv; q = np.c_[uv * taille, np.zeros(len(uv))]; from raster import fill
        _, ID, B = fill(np.c_[q[:, :2], np.zeros(len(q))], p.f2, taille, taille); k = ID >= 0; t = p.f2[ID[k]]; b = B[k][:, :, None]; pos = (p.V[m][t] * b).sum(1); nor = unit((p.N[m][t] * b).sum(1)); im[k] = p.peint(pos, nor); plein |= k
    i = ni.distance_transform_edt(~plein, return_distances=False, return_indices=True); print('atlas', W, H, 'rempli', round(plein.mean(), 2)); return im[i[0], i[1]]
def planches(P, taille):
    """packs the pictures of the sheets, each half once, and one small square for each tone"""
    parts, use = {}, []
    for p in P:
        if p.image is None: use.append(None); continue
        w = p.image.shape[1] // 2; hs = []
        for q in (p.image[:, :w], p.image[:, w:]): h = hashlib.md5(q.astype(np.uint8).tobytes()).hexdigest(); parts.setdefault(h, q); hs.append(h)
        use.append(hs)
    im = np.zeros((taille, taille, 3), np.float32); x = y = row = 0; at = {}
    for h, q in sorted(parts.items(), key=lambda a: -a[1].shape[0]):
        H, W = q.shape[:2]; e = 4
        if x + W + 2 * e > taille: x = 0; y += row; row = 0
        assert y + H + 2 * e <= taille, 'atlas trop petit'
        im[y:y + H + 2 * e, x:x + W + 2 * e] = np.pad(q, ((e, e), (e, e), (0, 0)), 'edge'); at[h] = (x + e, y + e, W, H); x += W + 2 * e; row = max(row, H + 2 * e)
    y += row; T = np.unique(np.concatenate([np.round(p.teinte) for p in P if p.teinte is not None]), axis=0); n = taille // 8; assert y + 8 * (len(T) // n + 1) <= taille; ix = {tuple(c): i for i, c in enumerate(T)}
    for i, c in enumerate(T): im[y + 8 * (i // n):y + 8 * (i // n) + 8, 8 * (i % n):8 * (i % n) + 8] = c
    print('planches', len(parts), 'hauteur', y, 'tons', len(T))
    for p, hs in zip(P, use):
        if hs is None: i = np.array([ix[tuple(c)] for c in np.round(p.teinte)]); uv = np.stack([(i % n * 8 + 4) / taille, (y + i // n * 8 + 4) / taille], 1); p.uv2 = np.zeros((len(p.V), 2)); p.uv2[p.F.ravel()] = np.repeat(uv, 3, 0)
        else:
            R = p.uv[:, 0] >= .5 if len(set(hs)) else None; u = np.where(R, p.uv[:, 0] * 2 - 1, p.uv[:, 0] * 2); A = np.array([at[h] for h in hs])[R.astype(int)]; p.uv2 = np.stack([(A[:, 0] + u * A[:, 2]) / taille, (A[:, 1] + p.uv[:, 1] * A[:, 3]) / taille], 1)
        p.m, p.f2 = np.arange(len(p.V)), p.F
    return im
def adoucir(p):
    """one normal for each place, so that light and ink line do not break at every facet"""
    k = np.round(p.V, 5); _, i = np.unique(k, axis=0, return_inverse=True); i = i.ravel(); g = np.cross(p.V[p.F[:, 1]] - p.V[p.F[:, 0]], p.V[p.F[:, 2]] - p.V[p.F[:, 0]]); S = np.zeros((i.max() + 1, 3)); [np.add.at(S, i[p.F[:, c]], g) for c in range(3)]; n = np.linalg.norm(S, axis=1); p.N = np.where((n[i] > 1e-12)[:, None], S[i] / np.maximum(n[i], 1e-12)[:, None], p.N)
# ---------- his face ----------
def yeux_de_loin():
    t = Toile(-.080, 1.390, .080, 1.550, 3200, PEAU)
    for s in (1, -1):
        q = lambda L: [(s * (36.8 + x) / 1000, 1.489 + y / 1000) for x, y in L]; t.plein(q([(-17, -5.5), (-11, .2), (-6, 3), (0, 4.9), (6, 5.9), (12, 6.4), (21.5, 5.2), (18, -2), (9, -6.6), (-3, -7.9), (-14, -6.6)]), C('f4f5ff')); t.plein(q([(8.4 * np.cos(a), -.8 + 8.6 * np.sin(a) * (1 if np.sin(a) < 0 else .72)) for a in np.linspace(0, 6.3, 24)]), C('2a34c8')); t.plein(q([(5 * np.cos(a), -5 + 3 * np.sin(a)) for a in np.linspace(0, 6.3, 16)]), C('e8b25c'))
        t.plein(q([(-18.5, -5.5), (-9, 3), (-3, 6.2), (11, 9.6), (23, 9.2), (28, 7.6), (21.5, 4.0), (12, 6.4), (0, 4.9), (-11, .2)]), C('1a1626')); t.trait([(s * x / 1000, y / 1000) for x, y in [(15, 1494.5), (27, 1500.5), (41, 1505.4), (55, 1509.4), (66, 1510.2)]], C('231d38'), .003)
    t.trait([(-.013, 1.4268), (.013, 1.4268)], C('7a4a46'), .0014); return t.im
def visage(chev):
    V, F, N = corps.visage(); X, Y, Z = V.T; y = corps._h(Y * 1000) / 1000; ear = np.abs(X) > .0688
    sh = np.array([[-.0542, 1.4580], [-.0185, 1.4562], [-.0051, 1.4535], [.0038, 1.4473], [.0127, 1.4401], [.0217, 1.4321], [.0261, 1.4276], [.0306, 1.4232], [.0351, 1.4196], [.0404, 1.4156], [.0458, 1.4126], [.0494, 1.4112], [.0529, 1.4080], [.0565, 1.4009], [.0797, 1.3777]]); op = .80 - .03 * np.clip(.5 + 125 * (np.interp(Z, sh[:, 0], sh[:, 1]) - y), 0, 1); op[ear] = .80
    # shade of the fringe on his skin
    from raster import fill
    k = 1250; H = chev.V - J['Head'] + DESSIN + [.0, -.0025, 0]; q = np.stack([(H[:, 0] + .09) * k, (H[:, 1] - 1.42) * k, H[:, 2] * k], 1); A, ID, _ = fill(q, chev.F, 226, 210); A = np.where(ID >= 0, A / k, -1); dist = np.full(len(V), 9.); ii = np.arange(210)[:, None]; jj = np.arange(226)[None]
    for i in np.nonzero((Z > .040) & (Y > 1.42) & ~ear)[0]:
        a, b = (Y[i] - 1.42) * k, (X[i] + .09) * k; y0, y1, x0, x1 = max(0, int(a) - 10), int(a) + 11, max(0, int(b) - 10), int(b) + 11; w = A[y0:y1, x0:x1] > Z[i]
        if w.any(): dist[i] = np.hypot(ii[y0:y1] - a, jj[:, x0:x1] - b)[w].min() / k
    op = np.minimum(op, .80 - .03 * np.clip(1 - dist / .006, 0, 1) * step(.040, .052, Z)); u = X * 1000; v = np.where((Z < 0) | ear, np.where(Y < 1.45, 0, 3000), Y * 1000) - 1480
    col = np.array([.800, .640, .560]) * np.where((ear | (Z < .01))[:, None], [.99, .95, .94], 1); p = Piece('visage', tete(V), F, None, N=N); p.poids = {'Head': np.ones(len(V))}; p.m, p.f2 = np.arange(len(V)), F; p.uv2 = np.stack([np.clip((X + .08) / .16, 0, 1), np.clip((1.550 - Y) / .16, 0, 1)], 1); bk = (Z < .0); p.uv2[bk] = [.02, .30]; p.uv1 = np.stack([u, v], 1); p.teint = np.c_[col, op / 4]; return p
# ---------- the file ----------
class Glb:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0', generator='atelier'), scene=0, scenes=[dict(nodes=[0])], nodes=[], meshes=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], accessors=[], bufferViews=[], skins=[], animations=[])
    def vue(s, raw, cible=None):
        while len(s.b) % 4: s.b += b'\0'
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=len(raw)); s.b += raw
        if cible: v['target'] = cible
        s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1
    def acc(s, a, t, cible=None, norm=False, bornes=False):
        a = np.asarray(a); C_ = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('<u2'): 5123, np.dtype('<i2'): 5122}[a.dtype]; d = dict(bufferView=s.vue(a.tobytes(), cible), componentType=C_, count=len(a), type=t)
        if norm: d['normalized'] = True
        if bornes: b = a.reshape(len(a), -1); d['min'], d['max'] = b.min(0).tolist(), b.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1
    def image(s, im): ok, raw = cv2.imencode('.png', cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_PNG_COMPRESSION, 9]); s.j['images'].append(dict(bufferView=s.vue(raw.tobytes()), mimeType='image/png')); s.j['textures'].append(dict(source=len(s.j['images']) - 1, sampler=0)); return len(s.j['textures']) - 1
    def ecrire(s, f):
        while len(s.b) % 4: s.b += b'\0'
        s.j['buffers'] = [dict(byteLength=len(s.b))]; s.j = {k: v for k, v in s.j.items() if v != []}; t = json.dumps(s.j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); open(f, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(s.b)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(s.b), 0x004E4942) + bytes(s.b))
NOM = 'Astre'
def main(f):
    CO, HA, CH = corps.pieces(), habits.pieces() + [], cheveux.pieces(); HA += habits.boucles(); FA = [visage(CH[0])]; j0, acc0, B = squelette(); ix = {b['nom']: i for i, b in enumerate(B)}
    for p in HA:
        if p.teinte is not None: adoucir(p)
    g = Glb(); A = atlas(CO, 2048); S = planches(HA, 2048)
    for p in CH: p.uv2, p.m, p.f2 = p.uv, np.arange(len(p.V)), p.F
    for i, b in enumerate(B): b['i'] = i + 1
    root_ = [b for b in B if b['par'] is None]; g.j['nodes'].append(dict(name=NOM, children=[b['i'] for b in root_])); gl = {b['nom']: (b['R'], b['p']) for b in B}
    for b in B:
        R, p = gl[b['par']] if b['par'] else (np.eye(3), np.zeros(3)); q = Rot.from_matrix(R.T @ b['R']).as_quat(); b['t'] = R.T @ (b['p'] - p); n = dict(name=b['nom'], translation=b['t'].tolist(), rotation=q.tolist()); ch = [c['i'] for c in B if c['par'] == b['nom']]
        if ch: n['children'] = ch
        if b['nom'] == 'Head': n['scale'] = [TETE] * 3
        g.j['nodes'].append(n)
    IB = np.zeros((len(B), 4, 4), '<f4')
    for i, b in enumerate(B): m = np.eye(4); m[:3, :3] = b['R'].T; m[:3, 3] = -b['R'].T @ b['p']; IB[i] = m.T
    g.j['skins'].append(dict(joints=[b['i'] for b in B], inverseBindMatrices=g.acc(IB.reshape(-1, 16), 'MAT4'), skeleton=root_[0]['i']))
    for nom, P, im in (('Corps', CO, A), ('Coat', HA, S), ('Hair', CH, CH[0].image), ('Face', FA, yeux_de_loin())):
        V = np.concatenate([p.V[p.m] for p in P]); N = np.concatenate([p.N[p.m] for p in P]); U = np.concatenate([p.uv2 for p in P]); o = np.cumsum([0] + [len(p.m) for p in P]); F = np.concatenate([p.f2 + o[i] for i, p in enumerate(P)]); W = np.zeros((len(V), len(B)), np.float32)
        for i, p in enumerate(P):
            w = getattr(p, 'poids', None); w = p.os(p.V) if w is None else w
            for k, q in w.items(): W[o[i]:o[i + 1], ix[k]] += np.asarray(q, np.float32)[p.m]
        a = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, a, 1); w[w < .004] = 0; assert (w.sum(1) > .5).all(), (nom, [(P[i].nom, w[o[i]:o[i + 1]].sum(1).min()) for i in range(len(P))]); w /= w.sum(1, keepdims=True); a[w == 0] = 0
        X = V[F]; F = F[np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) > 1e-11]
        at = dict(POSITION=g.acc(V.astype('<f4'), 'VEC3', 34962, bornes=True), NORMAL=g.acc(unit(N).astype('<f4'), 'VEC3', 34962), TEXCOORD_0=g.acc(U.astype('<f4'), 'VEC2', 34962), JOINTS_0=g.acc(a.astype('<u2'), 'VEC4', 34962), WEIGHTS_0=g.acc(w.astype('<f4'), 'VEC4', 34962))
        if nom == 'Face': p = P[0]; at.update(TEXCOORD_1=g.acc(p.uv1.astype('<f4'), 'VEC2', 34962), TEXCOORD_2=g.acc(p.teint[:, :2].astype('<f4'), 'VEC2', 34962), TEXCOORD_3=g.acc(p.teint[:, 2:].astype('<f4'), 'VEC2', 34962))
        g.j['materials'].append(dict(name=f'{NOM}_{nom}', pbrMetallicRoughness=dict(baseColorTexture=dict(index=g.image(im)), metallicFactor=0, roughnessFactor=1))); g.j['meshes'].append(dict(name=nom, primitives=[dict(attributes=at, indices=g.acc(F.astype('<u4').ravel(), 'SCALAR', 34963), material=len(g.j['materials']) - 1)])); g.j['nodes'].append(dict(name=nom, mesh=len(g.j['meshes']) - 1, skin=0)); g.j['nodes'][0]['children'].append(len(g.j['nodes']) - 1); print(nom, len(F), 'triangles', len(V), 'points')
    # her clips on his bones: the same turns, her hips' way made as much longer as his legs are
    src = {b['src']: b for b in B if b['src'] is not None}; k = (J['thigh_l'][1] - J['foot_l'][1]) / (.905 - .122); seen = {}
    for a in j0['animations']:
        d = dict(name=a['name'], samplers=[], channels=[])
        for c in a['channels']:
            b = src.get(c['target'].get('node')); path = c['target']['path']
            if b is None or path == 'scale' or (path == 'translation' and b['nom'] != 'pelvis'): continue
            s = a['samplers'][c['sampler']]; T = acc0(s['input'])[:, 0]; Q = acc0(s['output']); key = hashlib.md5(T.tobytes()).hexdigest()
            if key not in seen: seen[key] = g.acc(T.astype('<f4'), 'SCALAR', bornes=True)
            if path == 'rotation':
                if np.abs(Q - Q[0]).max() < 1e-5 and len(Q) > 2: Q = Q[:1]; key = 'z'; seen.setdefault('z', g.acc(np.zeros(1, '<f4'), 'SCALAR', bornes=True) if 'z' not in seen else 0)
                out = g.acc(np.round(Q / np.linalg.norm(Q, axis=1, keepdims=True) * 32767).astype('<i2'), 'VEC4', norm=True)
            else: out = g.acc((b['t'] + (Q - b['loc']) * k).astype('<f4'), 'VEC3')
            d['samplers'].append(dict(input=seen[key], output=out, interpolation='LINEAR')); d['channels'].append(dict(sampler=len(d['samplers']) - 1, target=dict(node=b['i'], path=path)))
        g.j['animations'].append(d)
    import coups; coups.ajouter(g, B, j0, acc0)
    g.ecrire(f); print(f, round(os.path.getsize(f) / 1e6, 2), 'Mo', len(B), 'os')
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, 'astre.glb'))
