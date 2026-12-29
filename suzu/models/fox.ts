import { Color, Vector3 } from "three";
import { HAIR, tone } from "../src/player/toon";
import { curve, grid, lock, table } from "./form";
import { Hang, TAU, attach, on } from "./kit";
import { Chain, HEAD, Rig } from "./rig";
import { Paint, Sculpt, Stamp, clamp, mix, smoothstep } from "./sculpt";

/** What makes her a fox: two ears that turn on a bone each, and a tail on a chain of six. */

const FUR = new Color().setRGB(0.560, 0.150, 0.045), HUB = new Vector3(0, 1.446, -0.006);
/** As in hair.ts: places on her head are given at the size they are seen. */
function toModel(p: Vector3): Vector3 { return p.clone().sub(HUB).divideScalar(HEAD).add(HUB); }

/* ---------- ears ---------- */

const ROOT = new Vector3(0.055, 1.646, 0.002), TALL = 0.138, HALF = 0.043;
function frame(side: number): Vector3[] {
    const up = new Vector3(0.36 * side, 1, -0.10).normalize(), face = new Vector3(0.34 * side, 0.04, 1); face.addScaledVector(up, -face.dot(up)).normalize();
    return [new Vector3().crossVectors(up, face).normalize(), up, face];
}
function ear(side: number): Stamp {
    const [over, up, face] = frame(side), root = ROOT.clone().multiply(new Vector3(side, 1, 1)), NU = 48, NV = 24;
    const made = grid(NU, NV, (u, v) => {
        // Round it: behind from 0 to a half, then the hollow in front.
        const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4, w = HALF * Math.pow(Math.max(0, 1 - Math.pow(v, 1.55)), 0.92) * mix(0.66, 1, smoothstep(0, 0.34, v)) + 0.0006, bulge = Math.sqrt(Math.max(0, 1 - q * q)), deep = 0.034 * Math.pow(1 - v, 0.7) + 0.0008;
        const z = u < 0.5 ? -bulge * deep : -bulge * bulge * Math.max(0, deep - 0.0060), lean = -0.010 * v * v;
        return toModel(root.clone().addScaledVector(over, q * w + side * 0.010 * v * v).addScaledVector(up, v * TALL).addScaledVector(face, z + lean + 0.012));
    }, true);
    return outside(made, toModel(root.clone().addScaledVector(up, TALL * 0.3).addScaledVector(face, -0.006)));
}
/** Turns a closed shape right side out, judged from its back, by a place inside it. */
function outside(s: Stamp, within: Vector3): Stamp {
    let sum = 0;
    const p = new Vector3(), n = new Vector3();
    for (let i = 0; i < s.position.length; i += 3) { p.fromArray(s.position, i).sub(within); n.fromArray(s.normal, i); sum += p.normalize().dot(n); }
    if (sum < 0) { for (let i = 0; i < s.normal.length; i++) { s.normal[i] = -s.normal[i]; } for (let i = 0; i < s.index.length; i += 3) { const k = s.index[i]; s.index[i] = s.index[i + 1]; s.index[i + 1] = k; } }
    return s;
}

/* ---------- tail ---------- */

const LINE = [[0, 0.940, -0.070], [0.004, 0.888, -0.170], [0.012, 0.842, -0.285], [0.022, 0.852, -0.405], [0.028, 0.930, -0.500], [0.026, 1.045, -0.545], [0.016, 1.165, -0.540], [0.004, 1.270, -0.500]].map((p) => new Vector3(p[0], p[1], p[2]));
/** Along it, and its half thickness there. */
const THICK = [[0, 0.018], [0.10, 0.030], [0.25, 0.056], [0.42, 0.080], [0.60, 0.092], [0.74, 0.084], [0.86, 0.058], [0.95, 0.026], [1, 0.002]];
const BONES = 6;
export function foxChains(): Chain[] {
    const ears = [1, -1].map((s): Chain => { const root = ROOT.clone().multiply(new Vector3(s, 1, 1)); return { name: s > 0 ? "ear_l" : "ear_r", parent: "Head", points: [toModel(root), toModel(root.clone().addScaledVector(frame(s)[1], TALL))] }; });
    return [...ears, { name: "tail", parent: "pelvis", points: Array.from({ length: BONES + 1 }, (_v, i) => curve(LINE, i / BONES)) }];
}

function tail(rig: Rig, to: Sculpt): void {
    const bones = Array.from({ length: BONES }, (_v, i) => rig.id.get(`tail_${i}`)!), pelvis = rig.id.get("pelvis")!, X = new Vector3(1, 0, 0);
    const axes = (t: number): Vector3[] => { const along = curve(LINE, Math.min(1, t + 0.01)).sub(curve(LINE, Math.max(0, t - 0.01))).normalize(), over = X.clone().addScaledVector(along, -along.x).normalize(); return [along, over, new Vector3().crossVectors(over, along)]; };
    const carry = (t: number, load: { add: (b: number, s: number) => void }): void => {
        const c = clamp(t, 0, 0.9999) * BONES - 0.5, i = Math.floor(c), f = smoothstep(0, 1, c - i), low = Math.max(0, i), high = Math.min(BONES - 1, i + 1), held = smoothstep(0.06, 0, t);
        load.add(pelvis, held); load.add(bones[low], (1 - f) * (1 - held)); load.add(bones[high], f * (1 - held));
    };
    const at = (t: number, a: number, out: number): Vector3 => { const [, x, y] = axes(t); return curve(LINE, t).addScaledVector(x, Math.sin(a) * out).addScaledVector(y, Math.cos(a) * out); };
    const NU = 72, NV = 90, body = outside(grid(NU, NV, (u, v) => { const a = u * TAU; return at(v, a, table(THICK, v) * (1 + 0.045 * Math.sin(a * 6 + v * 5) * smoothstep(0.1, 0.4, v))); }, true), curve(LINE, 0.5));
    const paint: Paint = (p) => { p.v = clamp(p.v, 0, 1); p.u = 30 + clamp(p.u, 0.0005, 0.9995); p.a = tone(HAIR, 0.5); };
    attach(to, body, FUR, (_x, _y, _z, _u, v, load) => carry(v, load), paint);
    // Tufts lie along it and lift at their points. No two are alike.
    let k = 0;
    for (const [t0, count, long, wide] of [[0.17, 5, 0.17, 0.040], [0.30, 6, 0.19, 0.056], [0.43, 7, 0.20, 0.064], [0.56, 7, 0.20, 0.066], [0.69, 7, 0.19, 0.056], [0.80, 5, 0.17, 0.040]]) {
        for (let i = 0; i < count; i++, k++) {
            const wild = Math.sin(k * 12.9898) * 0.5, more = Math.sin(k * 7.13 + 1), a = (i + 0.5 * (Math.round(t0 * 100) % 2) + 0.30 * wild) / count * TAU, from = t0 + 0.02 * more, end = Math.min(1.0, from + long * (1 + 0.22 * wild)), twist = 0.20 * more;
            const line = [0, 0.25, 0.5, 0.75, 1].map((f) => { const t = mix(from, end, f); return at(t, a + twist * f, table(THICK, t) * mix(0.93, 1.02, f) + mix(-0.004, 0.017, f * f)); });
            const made = lock(line, 20, (f) => wide * Math.pow(Math.sin(Math.PI * Math.pow(mix(0.04, 1, f), 0.62)), 0.85), (f) => 0.017 * (1 - f * 0.7), (f) => { const t = mix(from, end, f), p = at(t, a + twist * f, 1), q = curve(LINE, t); return p.sub(q); });
            attach(to, made, FUR, (_x, _y, _z, _u, v, load) => carry(mix(from, end, v), load), (p) => { const t = mix(from, end, p.v); p.v = t; p.u = 30 + clamp(((a / TAU) % 1 + 1) % 1 * 0.9 + 0.04 + 0.03 * Math.cos(p.u * TAU), 0.001, 0.999); p.a = tone(HAIR, 0.5); });
        }
    }
}

export function buildFox(rig: Rig, to: Sculpt): void {
    for (const side of [1, -1]) {
        const hang: Hang = on(rig.id.get(side > 0 ? "ear_l_0" : "ear_r_0")!);
        attach(to, ear(side), FUR, hang, (p) => { p.u = 40 + clamp(p.u, 0.001, 0.999); p.a = tone(HAIR, p.u < 40.5 ? 0.62 : 0.55); });
    }
    tail(rig, to);
}
