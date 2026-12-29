// @ts-nocheck
/**
 * Monsters with nothing human about their outline. A body is a list of soft lumps hung on the bones; they melt into one skin, which is then carved out and
 * painted. The bones are the ones every character has, set out anew by shape.ts, so every clip plays on a monster as well.
 */
import { SkinnedMesh, Vector3 } from "three";
import { add, horn, mirror, shape } from "./shape";
import { ball, carve, melt } from "../suzu/models/form";

const lin = (h) => [16, 8, 0].map((s) => { const v = (h >> s & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const blend = (a, b, t) => { t = Math.max(0, Math.min(1, t)); return a.map((v, i) => v + (b[i] - v) * t); };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Distance to the nearest edge between cells, and a number for the cell: cracks in stone. */
function cells(x, y, z, size) {
    x /= size; y /= size; z /= size; let a = 9, b = 9, id = 0; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    for (let i = -1; i < 2; i++) { for (let j = -1; j < 2; j++) { for (let k = -1; k < 2; k++) { const u = X + i, v = Y + j, w = Z + k, d = Math.hypot(u + hash(u, v, w) - x, v + hash(v, w, u) - y, w + hash(w, u, v) - z); if (d < a) { b = a; a = d; id = hash(u + 3, v + 5, w + 7); } else if (d < b) { b = d; } } } }
    return [(b - a) * size, id];
}
const stick = (x, y, z, a, b, ra, rb) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz || 1))); return Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t) - ra - (rb - ra) * t; };

const KINDS = {
    golem: {
        shape: { size: 1.45, shoulders: 1.12, chest: [1.9, 1.0, 1.4], waist: [1.4, 0.8, 1.3], hips: [1.5, 1, 1.3], neck: [0.3, 1], upperarm: [1.15, 1], forearm: [1.35, 1], hands: 1.7, thigh: [0.50, 1], shin: [0.48, 1], feet: 1.7, pose: { spine_03: [10, 0, 0], Head: [-8, 0, 0], upperarm_l: [0, 0, 4], upperarm_r: [0, 0, -4] } }, soft: 0.055, cell: 0.0155,
        lumps: (P) => [["spine_03", P("spine_03", 0, 0.08, 0), [0.40, 0.31, 0.29]], ["spine_01", P("spine_01", 0, 0.02, 0.02), [0.25, 0.20, 0.21]], ["pelvis", P("pelvis", 0, -0.02, 0), [0.27, 0.15, 0.21]], ["Head", P("Head", 0, 0.235, 0.12), [0.170, 0.150, 0.165]], ["Head", P("Head", 0, 0.300, 0.235), [0.150, 0.026, 0.062]],
            ...["_l", "_r"].flatMap((t) => { const s = t === "_l" ? 1 : -1; return [["upperarm" + t, P("upperarm" + t, 0.03 * s, 0.05, 0), [0.20, 0.17, 0.19]], ["upperarm" + t, "lowerarm" + t, 0.105, 0.09], ["lowerarm" + t, "hand" + t, 0.115, 0.165], ["hand" + t, P("middle_01" + t, 0, 0, 0), [0.145, 0.165, 0.155]], ["thigh" + t, "calf" + t, 0.135, 0.115], ["calf" + t, "foot" + t, 0.115, 0.135], ["foot" + t, P("foot" + t, 0, -0.09, 0.07), [0.135, 0.095, 0.195]]]; })],
        carveBy: (d, x, y, z) => { const [edge, id] = cells(x, y, z, 0.21); return d + 0.016 * Math.max(0, 1 - edge / 0.022) - 0.012 * id; },
        paint: (x, y, z, n) => { const [edge, id] = cells(x, y, z, 0.21), stone = blend(lin(0x747889), lin(0xa9a9ad), id), wave = Math.sin(x * 9 + z * 5) + Math.sin(z * 11 - x * 4) + Math.sin(y * 7 + x * 3), moss = Math.max(0, Math.min(1, (n.y - 0.52 + 0.10 * wave) * 5)); return blend(blend(lin(0x3fdbe2), stone, (edge - 0.006) / 0.010), lin(0x6f9a3f), moss); }, kind: 1,
        extra: (P) => { const e = P("Head", 0.066, 0.252, 0.272), out = []; for (const s of [1, -1]) { out.push({ stamp: orb([e.x * s, e.y, e.z], [0.034, 0.020, 0.026]), color: lin(0x9ffcff), kind: 1, open: 0.95, bone: "Head" }); }
            for (const [x, y, z, l, b] of [[0.30, 0.36, -0.06, 0.26, 1], [0.20, 0.38, -0.14, 0.34, 1], [0.41, 0.27, -0.04, 0.17, 1]]) { const q = P("spine_03", x, y - 0.09, z), a = horn([[q.x, q.y - 0.06, q.z], [q.x + 0.02, q.y + l * 0.3, q.z - 0.01], [q.x + 0.045, q.y + l * 0.65, q.z - 0.03], [q.x + 0.07, q.y + l, q.z - 0.05]], (t) => 0.050 * (t < 0.7 ? 1 : (1 - t) / 0.3), 6, 0.8, 10); for (const st of [a, mirror(a)]) { out.push({ stamp: st, color: (px, py) => blend(lin(0x2f9fc0), lin(0xb8f6ff), (py - q.y) / l), kind: 1, bone: "spine_03" }); } } return out; },
    },
    kabu: {
        shape: { size: 0.62, shoulders: 1.5, chest: [1.6, 0.8, 1.6], waist: [1.6, 0.6, 1.6], hips: [1.7, 0.8, 1.6], neck: [0.3, 1], upperarm: [0.62, 1], forearm: [0.62, 1], hands: 1.0, thigh: [0.50, 1], shin: [0.42, 1], feet: 1.6, pose: { upperarm_l: [0, 0, 34], upperarm_r: [0, 0, -34] } }, soft: 0.075, cell: 0.0095,
        lumps: (P) => [["spine_02", P("spine_02", 0, -0.02, 0.01), [0.205, 0.195, 0.190]], ["Head", P("Head", 0, 0.045, 0.01), [0.225, 0.185, 0.200]], ["pelvis", P("pelvis", 0, -0.01, 0), [0.160, 0.100, 0.150]],
            ...["_l", "_r"].flatMap((t) => { const s = t === "_l" ? 1 : -1; return [["upperarm" + t, "lowerarm" + t, 0.034, 0.030], ["lowerarm" + t, "hand" + t, 0.030, 0.034], ["hand" + t, P("hand" + t, 0.004 * s, -0.016, 0), [0.044, 0.044, 0.042]], ["thigh" + t, "calf" + t, 0.050, 0.043], ["calf" + t, "foot" + t, 0.043, 0.040], ["foot" + t, P("foot" + t, 0, -0.030, 0.022), [0.052, 0.036, 0.076]]]; })],
        carveBy: (d) => d, paint: (x, y, z, n, P) => { const b = P("spine_02", 0, 0, 0), belly = n.z > 0 ? 1 - Math.hypot((x - b.x) / 0.115, (y - b.y + 0.015) / 0.125) : -1; return belly > 0 ? blend(lin(0xcfe3a0), lin(0xf6f0cf), belly * 9) : blend(lin(0x4f9a4c), lin(0x86c75e), (y - 0.18) / 0.4); }, kind: 1,
        extra: (P) => { const out = [], put = (stamp, color, bone = "Head") => out.push({ stamp, color, kind: 1, open: 0.8, bone });
            for (const s of [1, -1]) { const e = P("Head", 0.079, 0.045, 0.186); put(orb([e.x * s, e.y, e.z], [0.036, 0.046, 0.026], [0.40 * s, 0]), lin(0x1a1620)); put(orb([e.x * s + 0.009, e.y + 0.017, e.z + 0.022], [0.0125, 0.0145, 0.008]), lin(0xffffff)); put(orb([e.x * s - 0.010, e.y - 0.019, e.z + 0.021], [0.0065, 0.0075, 0.006]), lin(0xffffff)); const c = P("Head", 0.132, -0.014, 0.160); put(orb([c.x * s, c.y, c.z], [0.025, 0.014, 0.012], [0.8 * s, 0]), lin(0xf08a78)); }
            const m = P("Head", 0, 0.004, 0.2135); put(horn([[-0.026, m.y + 0.008, m.z - 0.003], [-0.010, m.y - 0.005, m.z + 0.001], [0.010, m.y - 0.005, m.z + 0.001], [0.026, m.y + 0.008, m.z - 0.003]], (t) => 0.0042 * Math.sin(Math.PI * (0.12 + 0.76 * t)), 8), lin(0x3a1c1c));
            const h = P("Head", 0, 0.215, 0.01), stem = horn([[0, h.y - 0.02, h.z], [0.004, h.y + 0.05, h.z], [0.0, h.y + 0.10, h.z - 0.006], [-0.01, h.y + 0.14, h.z - 0.012]], (t) => 0.013 - 0.006 * t, 8); put(stem, lin(0x6a4a2c));
            for (const [a, l, w] of [[0.5, 0.17, 0.052], [2.6, 0.19, 0.056], [4.5, 0.14, 0.046]]) { const c = Math.cos(a), q = Math.sin(a), t = [-0.008, h.y + 0.125, h.z - 0.01]; put(horn([t, [t[0] + c * l * 0.35, t[1] + 0.045, t[2] + q * l * 0.35], [t[0] + c * l * 0.72, t[1] + 0.042, t[2] + q * l * 0.72], [t[0] + c * l, t[1] - 0.005, t[2] + q * l]], (k) => w * Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * k)) ** 0.8, 14, 0.16, 18), (x, y, z) => blend(lin(0x3f8a3a), lin(0xa6dd62), Math.hypot(x, z) / l)); }
            return out; },
    },
};
/** An egg, turned about y and x. */
function orb(at, size, turn = [0, 0]) {
    const out = { position: [], normal: [], index: [] }, U = 24, V = 14, cy = Math.cos(turn[0]), sy = Math.sin(turn[0]);
    for (let j = 0; j <= V; j++) { for (let i = 0; i <= U; i++) { const a = i / U * Math.PI * 2, b = j / V * Math.PI, d = [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)], p = d.map((v, k) => v * size[k]), n = d.map((v, k) => v / size[k]), l = Math.hypot(...n), r = ([x, y, z]) => [x * cy + z * sy, y, z * cy - x * sy], q = r(p), m = r(n); out.position.push(...q.map((v, k) => v + at[k])); out.normal.push(...m.map((v) => v / l)); if (i < U && j < V) { const k = j * (U + 1) + i; out.index.push(k, k + U + 1, k + 1, k + 1, k + U + 1, k + U + 2); } } }
    return out;
}

export async function creature(kind, root, clips) {
    const K = KINDS[kind], meshes = []; root.traverse((o) => { if (o instanceof SkinnedMesh) { meshes.push(o); } });
    const { now, reach } = shape(root, clips, K.shape), own = meshes.find((m) => m.name === "Coat"), size = 1; for (const m of meshes) { if (m !== own) { m.removeFromParent(); } }
    root.getObjectByName("Head").scale.setScalar(1);
    const big = K.shape.size, P = (n, x, y, z) => now.get(n).clone().add(new Vector3(x, y, z).multiplyScalar(kind === "golem" ? big / 1.45 * 1.0 : 1));
    const lumps = K.lumps(P).map(([bone, a, b, c]) => a instanceof Vector3 ? { bone, d: (x, y, z) => ball(x, y, z, a.x, a.y, a.z, ...b) } : { bone, d: ((A, B) => (x, y, z) => stick(x, y, z, A, B, b, c))(now.get(bone), now.get(a)) });
    let low = Infinity;
    const body = (x, y, z) => { let d = 9; for (const l of lumps) { d = melt(d, l.d(x, y, z), K.soft); } return K.carveBy(d, x, y, z); };
    const g = own.geometry; for (const k of Object.keys(g.attributes)) { g.deleteAttribute(k); } g.index = null;
    const lo = new Vector3(9, 9, 9), hi = new Vector3(-9, -9, -9); for (const v of now.values()) { lo.min(v); hi.max(v); } const pad = kind === "golem" ? 0.45 : 0.24;
    const skin = await carve(body, lo.addScalar(-pad), hi.addScalar(pad), K.cell), q = new Vector3();
    const carry = (x, y, z) => { const near = new Map(); for (const l of lumps) { near.set(l.bone, Math.min(near.get(l.bone) ?? 9, l.d(x, y, z))); } const least = Math.min(...near.values()), list = [...near].map(([b, d]) => [b, Math.exp(-(d - least) / (K.soft * 0.28))]).sort((a, b) => b[1] - a[1]).slice(0, 4), all = list.reduce((s, v) => s + v[1], 0); return list.map(([b, w]) => [b, w / all]); };
    let i = 0; const N = skin.normal, C = []; for (let k = 0; k < skin.position.length; k += 3) { C.push(K.paint(skin.position[k], skin.position[k + 1], skin.position[k + 2], q.fromArray(N, k), P)); low = Math.min(low, skin.position[k + 1]); }
    add(own, [{ stamp: skin, color: () => C[i++], kind: K.kind, carry }, ...K.extra(P)]);
    // The soles touch the ground whatever the lumps came to.
    const X = g.getAttribute("position").array; for (let k = 1; k < X.length; k += 3) { X[k] -= low; }
    const at = own.skeleton, M = at.boneInverses; for (let k = 0; k < M.length; k++) { if (at.bones[k].name !== "root") { const m = M[k].clone().invert(); m.elements[13] -= low; M[k].copy(m.invert()); } }
    root.getObjectByName("pelvis").position.z -= low; for (const c of clips) { for (const t of c.tracks) { if (t.name === "pelvis.position") { t.values = Float32Array.from(t.values, (v, k) => k % 3 === 2 ? v - low : v); } } }
    console.log(kind, skin.index.length / 3, "triangles"); return reach;
}
