// @ts-nocheck
/**
 * Short hair, laid lock by lock on whatever head the character has. Locks grow from the crown in layers, each a domed blade that narrows to a point,
 * hugs the skull and then lifts off it. The nine hair chains of the skeleton are moved under them, so that they swing like long hair does.
 */
import { BufferAttribute, Matrix4, SkinnedMesh, Vector3 } from "three";
import { add } from "./shape";

const DEG = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const MID = new Vector3(0, 1.530, -0.012), A = 48, F = 30;
const toward = (a, f) => new Vector3(Math.sin(f * DEG) * Math.sin(a * DEG), Math.cos(f * DEG), Math.sin(f * DEG) * Math.cos(a * DEG));

/** How far her skull reaches from MID, by the turn from the front (to her left) and the fall from straight up, in degrees. */
function skull(face) {
    const P = face.geometry.getAttribute("position"), d = new Vector3(), grid = new Float32Array(A * (F + 1)); let r = grid;
    for (let i = 0; i < P.count; i++) { d.fromBufferAttribute(P, i).sub(MID); const l = d.length(), f = Math.acos(d.y / l) / DEG / 180 * F, a = ((Math.atan2(d.x, d.z) / DEG + 360) % 360) / 360 * A; if (l > 0.13) { continue; } for (const y of [Math.floor(f), Math.ceil(f)]) { for (const x of [Math.floor(a), Math.ceil(a)]) { const k = Math.min(F, y) * A + x % A; r[k] = Math.max(r[k], l); } } }
    for (let pass = 0; pass < 40; pass++) { const n = Float32Array.from(r); for (let y = 0; y <= F; y++) { for (let x = 0; x < A; x++) { let s = 0, c = 0; for (const [v, u] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const q = r[Math.max(0, Math.min(F, y + v)) * A + (x + u + A) % A]; if (q > 0) { s += q; c++; } } if (c && (r[y * A + x] === 0 || pass < 2)) { n[y * A + x] = r[y * A + x] === 0 ? s / c : (s / c + r[y * A + x]) / 2; } } } r = n; }
    return (a, f) => { const x = ((a % 360 + 360) % 360) / 360 * A, y = Math.max(0, Math.min(F - 0.001, f / 180 * F)), i = Math.floor(x), j = Math.floor(y), g = (v, u) => r[v * A + u % A]; return mix(mix(g(j, i), g(j, i + 1), x - i), mix(g(j + 1, i), g(j + 1, i + 1), x - i), y - j); };
}

/** One lock along `at(t)`, `out(t)` the way it faces: `half` its width, `deep` how far it domes. */
function blade(at, out, half, deep, rings = 22) {
    const s = { position: [], normal: [], index: [], u: [], t: [] }, U = [-1, -0.82, -0.45, 0, 0.45, 0.82, 1, 0.5, -0.5], n = U.length, w = n + 1, way = new Vector3(), over = new Vector3(), p = [];
    for (let i = 0; i <= rings; i++) {
        const t = 1 - (1 - i / rings) ** 1.15, c = at(t), o = out(t); way.copy(at(Math.min(1, t + 0.02))).sub(at(Math.max(0, t - 0.02))).normalize(); over.crossVectors(o, way).normalize(); const up = new Vector3().crossVectors(way, over).normalize(), h = half(t), d = Math.min(deep, h * 0.8);
        for (let k = 0; k <= n; k++) { const x = U[k % n], top = k % n < 7; p.push(c.clone().addScaledVector(over, x * h).addScaledVector(up, top ? d * Math.sqrt(Math.max(0, 1 - x * x)) : -0.22 * d)); s.u.push(x); s.t.push(top ? t : -1); }
    }
    const du = new Vector3(), dv = new Vector3(), g = (i, k) => p[Math.max(0, Math.min(rings, i)) * w + (k + n) % n];
    for (let i = 0; i <= rings; i++) { for (let k = 0; k <= n; k++) { const q = Math.min(i, rings - 1); du.copy(g(q, k + 1)).sub(g(q, k - 1)); dv.copy(g(i + 1, k)).sub(g(i - 1, k)); du.cross(dv).normalize(); if (du.dot(p[i * w + k].clone().sub(at(Math.min(1, i / rings)))) < 0 && k < 7 && k > 0) { du.negate(); } p[i * w + k].toArray(s.position, s.position.length); s.normal.push(du.x, du.y, du.z); if (i < rings && k < n) { const z = i * w + k; s.index.push(z, z + 1, z + w, z + 1, z + w + 1, z + w); } } }
    // Every triangle faces the way its points do.
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), m = new Vector3(), I = s.index; for (let t = 0; t < I.length; t += 3) { a.fromArray(s.position, I[t] * 3); b.fromArray(s.position, I[t + 1] * 3).sub(a); c.fromArray(s.position, I[t + 2] * 3).sub(a); m.fromArray(s.normal, I[t] * 3).add(c.clone().fromArray(s.normal, I[t + 1] * 3)); c.fromArray(s.position, I[t + 2] * 3).sub(a); if (b.cross(c).dot(m) < 0) { [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]]; } }
    return s;
}

/**
 * long: how far the locks fall (1: to the nape and the brow), flare: metres their tips stand off, spike: metres the top ones rise, sweep: degrees the
 * fringe is combed to her left, wide: half a lock's width, part: false for hair brushed back off the brow.
 */
export function locks(root, color, { long = 1, flare = 0.016, spike = 0.02, sweep = 24, wide = 0.020, back = false, seed = 5, curl = 0 } = {}) {
    const find = (n) => { let f; root.traverse((o) => { if (o instanceof SkinnedMesh && o.name === n) { f = o; } }); return f; }, face = find("Face"), reach = skull(face); find("Hair")?.removeFromParent();
    let s = seed; const dice = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, near = (v, k) => v + (dice() - 0.5) * 2 * k, all = [];
    /** From turn a0, fall f0 to a1, f1: `low` metres off the skull, `rise` more at its tip. */
    const lay = (a0, f0, a1, f1, half, low, rise, bend = 0) => {
        const at = (t) => { const f = mix(f0, f1, t), a = mix(a0, a1, t ** 1.5) + bend * Math.sin(t * Math.PI * 1.6) * t; return toward(a, f).multiplyScalar(reach(a, f) + low * ease(0, 0.18, t) + 0.001 + rise * t ** 2.6).add(MID); };
        all.push({ at, a: a1, f: f1, half, stamp: blade(at, (t) => at(t).sub(MID).normalize(), (t) => half * (0.45 + 0.55 * ease(0, 0.38, t)) * Math.max(0.004, 1 - Math.max(0, (t - 0.30) / 0.70) ** 1.9), 0.0085), tone: near(1, 0.07), shift: near(0, 3.5) });
    };
    const ring = (count, from, to, go) => { for (let i = 0; i < count; i++) { go(mix(from, to, (i + 0.5) / count) + near(0, 0.22 * (to - from) / count), i); } };
    const cur = (i) => curl * (i % 2 ? 1 : -1);
    // The nape and the sides, then a layer over them, then the crown.
    ring(15, 62, 298, (a, i) => lay(a, 58, near(a, 5), near(mix(103, 116, ease(100, 150, Math.abs(180 - a) > 80 ? 0 : 180 - Math.abs(180 - a))) * mix(0.9, 1, long), 3), wide * 0.95, 0.004, flare * 0.35, cur(i)));
    ring(15, 48, 312, (a, i) => lay(a, 34, near(a, 8), near(mix(80, 92, dice()) * long, 4), wide * 1.1, 0.0095, flare * near(1, 0.3), cur(i)));
    ring(13, 40, 320, (a, i) => lay(mix(a, 180, 0.15), 12, near(a, 10), near(64 * long, 7), wide * 1.2, 0.015, flare * 1.1 + spike * near(0.45, 0.3), cur(i)));
    if (back) { ring(9, -62, 62, (a, i) => lay(a * 0.9, 67, a * 1.5 + near(0, 6), near(18, 6), wide * 1.1, 0.013, spike * near(0.9, 0.3), cur(i))); }
    else {
        ring(8, -68, 66, (a, i) => lay(a * 0.55 - 6, 14, a + sweep * 0.35 * Math.cos(a * DEG), near(mix(80, 92, ease(20, 66, Math.abs(a))) * mix(0.9, 1, long), 3), wide * 1.0, 0.011, 0.004 + flare * 0.25, cur(i) * 0.6));
        ring(6, -50, 50, (a, i) => lay(a * 0.5 - 8, 10, a + sweep * 0.55, near(72, 4), wide * 0.95, 0.017, 0.006 + flare * 0.5, cur(i) * 0.6));
    }
    // A few that stand up at the top.
    ring(9, 0, 360, (a, i) => lay(a, 3, near(a, 14), near(mix(26, 46, i % 2), 4), wide * 0.95, 0.019 + 0.10 * spike, spike * mix(0.75, 0.40, i % 2) * near(1, 0.25), cur(i)));

    /* ---------- bones ---------- */
    const coat = find("Coat"), bones = coat.skeleton.bones, id = new Map(bones.map((b, i) => [b.name, i])), hub = coat.skeleton.boneInverses[id.get("Head")].clone().invert(), turn = new Matrix4().extractRotation(hub).invert(), spot = new Vector3().setFromMatrixPosition(hub);
    // Locks that end near each other share a chain: three at the back, two at each side, two in the fringe.
    const seats = [[180, 95], [140, 80], [220, 80], [95, 80], [265, 80], [30, 75], [-30, 75], [90, 35], [270, 35]].map(([a, f]) => ({ way: toward(a, f), list: [] }));
    for (const l of all) { const w = toward(l.a, l.f); l.seat = seats.reduce((best, x, i) => x.way.dot(w) > seats[best].way.dot(w) ? i : best, 0); seats[l.seat].list.push(l); }
    seats.forEach((seat, g) => {
        if (!seat.list.length) { return; } const mean = (t) => seat.list.reduce((v, l) => v.add(l.at(t)), new Vector3()).multiplyScalar(1 / seat.list.length), joints = [0.35, 0.68, 1, 1.05, 1.1].map((t, i) => i < 3 ? mean(t) : mean(1).add(new Vector3(0, -0.004 * (i - 2), 0))); let above = spot;
        joints.forEach((p, k) => { const i = id.get(`hair${g}_${k}`), b = bones[i]; if (!b) { return; } b.position.copy(p).sub(above).applyMatrix4(turn); above = p; const inverse = hub.clone().setPosition(p).invert(); root.traverse((o) => { if (o instanceof SkinnedMesh) { o.skeleton.boneInverses[i].copy(inverse); } }); });
    });
    root.updateMatrixWorld(true);

    /* ---------- a cap under it, and the paint ---------- */
    const X = face.geometry.getAttribute("position"), N = face.geometry.getAttribute("normal"), T = face.geometry.index.array, p = new Vector3(), n = new Vector3(), ids = new Map(), cap = { position: [], normal: [], index: [] };
    const edge = (a) => { const x = Math.min(180, Math.abs(((a + 180) % 360 + 360) % 360 - 180)); return x < 45 ? 62 : x < 80 ? mix(62, 80, (x - 45) / 35) : x < 100 ? 84 : mix(90, 116, ease(100, 150, x)); }, inside = (i) => { p.fromBufferAttribute(X, i).sub(MID); return Math.acos(p.y / p.length()) / DEG < edge(Math.atan2(p.x, p.z) / DEG); };
    for (let t = 0; t < T.length; t += 3) { if (inside(T[t]) && inside(T[t + 1]) && inside(T[t + 2])) { for (let k = 0; k < 3; k++) { const i = T[t + k]; if (!ids.has(i)) { ids.set(i, cap.position.length / 3); p.fromBufferAttribute(X, i); n.fromBufferAttribute(N, i).normalize(); p.addScaledVector(n, 0.003); cap.position.push(p.x, p.y, p.z); cap.normal.push(n.x, n.y, n.z); } cap.index.push(ids.get(i)); } } }
    const dark = color.map((c, i) => c * [0.42, 0.38, 0.46][i]), pale = color.map((c, i) => Math.min(1, c * 1.55 + [0.055, 0.05, 0.06][i]));
    add(coat, [{ stamp: cap, color: dark, kind: 3, bone: "Head" }, ...all.map((l) => {
        const { u, t: far } = l.stamp, colors = u.map((x, i) => {
            const t = far[i]; if (t < 0) { return dark; } p.fromArray(l.stamp.position, i * 3).sub(MID); const f = Math.acos(p.y / p.length()) / DEG, tooth = 4.5 * Math.abs(((x * 2.2 + l.shift) % 1 + 1) % 1 - 0.5), lit = ease(39 + l.shift - tooth, 41 + l.shift - tooth, f) * ease(53 + l.shift + tooth * 1.5, 50 + l.shift + tooth * 1.5, f) * (Math.abs(x) < 0.9 ? 0.75 : 0), low = 0.55 * ease(0.30, 0, t) + 0.45 * ease(0.78, 1, Math.abs(x)) + 0.25 * ease(0.6, 1, t);
            return color.map((c, k) => mix(mix(c * l.tone, dark[k], Math.min(1, low)), pale[k], lit));
        });
        const chain = `hair${l.seat}_`;
        return { stamp: l.stamp, colors, kind: 3, open: 0.62, carry: (x, y, z, i) => { const t = i === undefined ? 0 : Math.floor(i / 10) / 22, a = ease(0.25, 0.55, t), b = ease(0.55, 0.85, t); return [["Head", 1 - a], [chain + 0, a * (1 - b)], [chain + 1, a * b]].filter((q) => q[1] > 0); } };
    })]);
}
