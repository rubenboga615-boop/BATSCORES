import { Color, Vector3 } from "three";
import { CLOTH, GEAR, tone } from "../src/player/toon";
import { Figure, figureOf, flesh, rim } from "./figure";
import { Surface, grid, lock, shell, table, tube } from "./form";
import { Hang, TAU, attach, on, plain } from "./kit";
import { Chain, Rig } from "./rig";
import { Paint, Sculpt, Stamp, clamp, mix, smoothstep } from "./sculpt";

/** What Suzu wears over her top: a pleated skirt, loose sleeves tied to her upper arms, a sash with its bow, and the bell she is named for. */

export const TEAL = new Color(0x1f7f7c), LINING = new Color(0xe9d9c4), RED = new Color(0xb4322f), GOLD = new Color(0xe0a63a), DARK = new Color(0x2a1512);

/* ---------- the skirt ---------- */

/** Pleats, the net of bones that carries them, and how finely it is meshed. */
export const CHAINS = 22, ACROSS = 220, DOWN = 26;
const PLEATS = 22, WAIST = 0.992, HEM = 0.690, JOINTS = [0.962, 0.916, 0.870, 0.824, 0.778, 0.733, 0.688];
export const ROWS = JOINTS.length;
/** Height, and how far the skirt stands off her waist there. */
const FLARE = [[0.680, 0.112], [0.760, 0.088], [0.840, 0.060], [0.900, 0.038], [0.950, 0.027], [0.992, 0.011]];
function hemAt(a: number): number { return HEM - 0.014 * Math.cos(a); }
const girdle = new Map<number, number>();
/** `a` is 0 in front and turns to her left. */
function skirtAt(a: number, y: number, lift = 0, pleated = 1): Vector3 {
    const key = Math.round(a * 1e4);
    let r = girdle.get(key);
    if (r === undefined) { const p = rim(a, 0.968, 0); r = Math.hypot(p.x, p.z - 0.022); girdle.set(key, r); }
    // Knife pleats: a slow rise, a quick fall.
    const t = ((a / TAU * PLEATS) % 1 + 1) % 1, saw = t < 0.80 ? t / 0.80 : (1 - t) / 0.20, deep = 0.017 * smoothstep(0.985, 0.74, y) * pleated;
    const far = r + table(FLARE, y) + (smoothstep(0, 1, saw) - 0.5) * deep + lift;
    return new Vector3(Math.sin(a) * far, y, 0.022 + Math.cos(a) * far);
}
export function skirtChains(): Chain[] {
    return Array.from({ length: CHAINS }, (_v, i): Chain => ({ name: "skirt" + i, parent: "pelvis", points: JOINTS.map((y) => skirtAt(i / CHAINS * TAU, y, 0, 0)) }));
}

/** The bow at her back and the cord in front: two loops, two tails, two ends. */
const BACK = 1.050, WIDE = 0.098, TAIL = 0.150;
function knot(fig: Figure) { const at = rim(Math.PI, BACK, 0.0185, fig.core), face = new Vector3(0, 0.10, -1).normalize(), up = new Vector3(0, 1, 0), over = new Vector3().crossVectors(up, face).normalize(); return (x: number, y: number, z: number): Vector3 => at.clone().addScaledVector(over, x).addScaledVector(up, y).addScaledVector(face, z); }
export function looseChains(rig: Rig): Chain[] {
    const fig = figureOf(rig), out: Chain[] = [], k = knot(fig), front = rim(0, 1.036, 0.0155, fig.core);
    for (const side of [1, -1]) { const { at } = arm(fig, side); const tag = side > 0 ? "_l" : "_r"; CUFFS.forEach((d, k) => { for (let i = 0; i < CUFF; i++) { out.push({ name: `net${tag}_${k}_${i}`, parent: (d < fig.shoulder.distanceTo(fig.elbow) ? "upperarm" : "lowerarm") + tag, points: [at(i / CUFF * TAU, d)] }); } }); }
    [1, -1].forEach((s, i) => {
        out.push({ name: "bow" + i, parent: "spine_01", points: [k(s * 0.012, 0.004, 0.006), k(s * WIDE * 0.6, WIDE * 0.20, 0.014), k(s * WIDE * 1.12, WIDE * 0.10, 0.002)] });
        out.push({ name: "bowtail" + i, parent: "spine_01", points: [k(0, 0, 0.004), k(s * WIDE * 0.17, -TAIL * 0.33, WIDE * 0.10), k(s * WIDE * 0.30, -TAIL * 0.68, WIDE * 0.07), k(s * WIDE * 0.40, -TAIL, WIDE * 0.02)] });
        out.push({ name: "cord" + i, parent: "spine_01", points: [front.clone(), front.clone().add(new Vector3(s * 0.012, -0.040, 0.008)), front.clone().add(new Vector3(s * 0.015, -0.080, 0.014))] });
    });
    return out;
}

function twoSided(nu: number, nv: number, front: Paint, back: Paint): Paint { const n = (nu + 1) * (nv + 1); let k = 0; return (p) => { const at = k++; (at < n || at >= 2 * n ? front : back)(p); }; }
function dye(p: { r: number; g: number; b: number }, c: Color, k = 1): void { p.r = c.r * k; p.g = c.g * k; p.b = c.b * k; }

function skirt(rig: Rig, to: Sculpt): void {
    const id = (n: string): number => rig.id.get(n)!, NU = ACROSS, NV = DOWN, pelvis = id("pelvis");
    const bones = Array.from({ length: CHAINS }, (_v, i) => JOINTS.map((_y, k) => id(`skirt${i}_${k}`)));
    const at: Surface = (u, v) => { const a = u * TAU; return skirtAt(a, mix(hemAt(a), WAIST, v)); };
    const hang: Hang = (_x, y, _z, u, _v, load) => {
        const c = u * CHAINS, i = Math.floor(c) % CHAINS, f = c - Math.floor(c), hung = smoothstep(0.986, 0.955, y);
        // A point follows the four knots of the net round it.
        let row = 0; while (row < ROWS - 2 && y < JOINTS[row + 1]) { row++; }
        const g = clamp((JOINTS[row] - y) / (JOINTS[row] - JOINTS[row + 1]), 0, 1);
        for (const [k, s] of [[i, 1 - f], [(i + 1) % CHAINS, f]]) { load.add(bones[k][row], s * hung * (1 - g)); load.add(bones[k][row + 1], s * hung * g); }
        load.add(pelvis, 1 - hung);
    };
    attach(to, shell(NU, NV, at, 0.0028, true), TEAL, hang, twoSided(NU, NV, (p) => { const u = p.u, a = u * TAU; p.v = p.y - hemAt(a); p.u = 10 + clamp(u, 0.0005, 0.9995); p.a = tone(CLOTH, 0.5); }, (p) => { dye(p, TEAL, 0.42); p.u = -1; p.a = tone(CLOTH, 0.10); }));
}

/* ---------- sleeves ---------- */

// Metres down the arm, and how far the cloth stands off its middle.
const FROM = 0.118, TILL = 0.468, SLEEVE = [[0.118, 0.0385], [0.150, 0.0430], [0.200, 0.0440], [0.260, 0.0480], [0.330, 0.0580], [0.400, 0.0700], [0.468, 0.0800]];
/** Each sleeve hangs on a net: this many knots round, in rows this far down the arm. The knots above the elbow are carried by the upper arm, the others by the forearm, and in the game the cloth engine moves them all. */
export const CUFF = 12; const CUFFS = [0.118, 0.155, 0.192, 0.226, 0.258, 0.296, 0.350, 0.409, 0.466];
function arm(fig: Figure, side: number) {
    const flat = new Vector3(side, 1, 1), a = fig.shoulder.clone().multiply(flat), b = fig.elbow.clone().multiply(flat), c = fig.wrist.clone().multiply(flat), UP = a.distanceTo(b);
    const dir1 = b.clone().sub(a).normalize(), dir2 = c.clone().sub(b).normalize(), out = new Vector3(side, 0, 0).addScaledVector(dir1, -dir1.x * side).normalize(), ahead = new Vector3().crossVectors(dir1, out).multiplyScalar(side).normalize();
    if (ahead.z < 0) { ahead.negate(); }
    const middle = (d: number): Vector3 => d < UP ? a.clone().addScaledVector(dir1, d) : b.clone().addScaledVector(dir2, d - UP);
    const at = (turn: number, d: number, lift = 0): Vector3 => {
        const o = Math.sin(turn) * side, f = Math.cos(turn), low = smoothstep(0.20, TILL, d);
        // It hangs back and out, close beside her skirt, and gathers in soft folds.
        const r = table(SLEEVE, d) * (1 + low * (0.30 * Math.max(0, -f) - 0.24 * Math.max(0, -o) + 0.05 * Math.max(0, o))) + low * 0.0035 * Math.sin(turn * 7 + d * 9) + 0.0022 * (1 - low) * Math.sin(turn * 9 + 2) * smoothstep(FROM, FROM + 0.03, d) + lift;
        return middle(d + low * 0.030 * Math.max(0, -f)).addScaledVector(out, o * r).addScaledVector(ahead, f * r);
    };
    return { at, UP, out, dir1 };
}
function sleeve(rig: Rig, fig: Figure, to: Sculpt, side: number): void {
    const { at, out, dir1 } = arm(fig, side), tag = side > 0 ? "_l" : "_r", upper = rig.id.get("upperarm" + tag)!, NU = 72, NV = 44;
    const bones = Array.from({ length: CUFF }, (_v, i) => CUFFS.map((_d, k) => rig.id.get(`net${tag}_${k}_${i}_0`)!));
    const hang: Hang = (_x, _y, _z, u, v, load) => {
        const d = mix(TILL, FROM, v), c = u * CUFF, i = Math.floor(c) % CUFF, f = c - Math.floor(c);
        let row = 0; while (row < CUFFS.length - 2 && d > CUFFS[row + 1]) { row++; }
        const g = clamp((d - CUFFS[row]) / (CUFFS[row + 1] - CUFFS[row]), 0, 1);
        for (const [k, s] of [[i, 1 - f], [(i + 1) % CUFF, f]]) { load.add(bones[k][row], s * (1 - g)); load.add(bones[k][row + 1], s * g); }
    };
    const made = shell(NU, NV, (u, v) => at(u * TAU, mix(TILL, FROM, v)), 0.0030, true);
    attach(to, made, TEAL, hang, twoSided(NU, NV, (p) => { p.v = p.v * (TILL - FROM); p.u = 20 + clamp(p.u, 0.0005, 0.9995); p.a = tone(CLOTH, 0.5); }, (p) => { if (mix(TILL, FROM, p.v) > 0.33) { dye(p, LINING); } else { dye(p, TEAL, 0.55); } p.u = -1; p.a = tone(CLOTH, 0.14); }));
    // A red cord ties it above, with a small bow outside.
    const ring = Array.from({ length: 14 }, (_v, i) => at(i / 14 * TAU, FROM + 0.017, 0.0010)), tie: Hang = on(upper), knot = at(Math.PI / 2 * side, FROM + 0.017, 0.004);
    attach(to, tube(ring, 56, 10, () => 0.0034, true), RED, tie, plain(CLOTH));
    bow(to, knot, out, dir1.clone().negate(), 0.030, 0.050, tie);
}

/** A tied bow: two loops, two ends and the knot. `face` is the way it looks, `up` the way up on it. */
function bow(to: Sculpt, at: Vector3, face: Vector3, up: Vector3, wide: number, tail: number, hang: Hang, color = RED, part?: (loop: boolean, s: number) => Hang): void {
    const over = new Vector3().crossVectors(up, face).normalize(), p = (x: number, y: number, z: number): Vector3 => at.clone().addScaledVector(over, x).addScaledVector(up, y).addScaledVector(face, z);
    for (const s of [1, -1]) {
        const thick = wide * 0.20;
        attach(to, lock([p(0, 0, 0), p(s * wide * 0.45, wide * 0.20, wide * 0.16), p(s * wide * 0.95, wide * 0.24, wide * 0.10), p(s * wide * 1.12, wide * 0.08, 0)], 16, (t) => wide * (0.20 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.78 * t)), 0.8)), () => thick, () => face), color, part ? part(true, s) : hang, plain(CLOTH));
        attach(to, lock([p(0, 0, 0), p(s * wide * 0.22, -tail * 0.40, wide * 0.10), p(s * wide * 0.40, -tail, wide * 0.02)], 14, (t) => wide * (0.18 + 0.34 * t) * (t > 0.97 ? 0.75 : 1), () => thick * 0.45, () => face), color, part ? part(false, s) : hang, plain(CLOTH, 0.42));
    }
    attach(to, ballOf(p(0, 0.02 * wide, wide * 0.10), wide * 0.20, 1.15), color, hang, plain(CLOTH));
}
function ballOf(at: Vector3, r: number, tall = 1, nu = 24, nv = 14): Stamp {
    return grid(nu, nv, (u, v) => { const a = u * TAU, b = (v - 0.5) * Math.PI * 0.998; return new Vector3(at.x + Math.sin(a) * Math.cos(b) * r, at.y + Math.sin(b) * r * tall, at.z + Math.cos(a) * Math.cos(b) * r); }, true);
}

/* ---------- sash and bell ---------- */

const SASH_LOW = 0.984, SASH_HIGH = 1.086;
function sash(rig: Rig, fig: Figure, to: Sculpt): void {
    const carry = flesh(rig, fig), hang: Hang = (x, y, z, _u, _v, load) => { carry(x, y, z, (b, s) => load.add(b, s)); }, NU = 72, NV = 8;
    const at = (a: number, y: number, out: number): Vector3 => rim(a, y, out + 0.0085, fig.core);
    const over = (u: number, v: number): Vector3 => { const y = mix(SASH_LOW, SASH_HIGH, v), p = at(u * TAU, y, 0); return p; };
    attach(to, shell(NU, NV, over, 0.0045, true), RED, hang, twoSided(NU, NV, (p) => { p.u = 50 + clamp(p.u, 0.0005, 0.9995); p.v = p.y - SASH_LOW; p.a = tone(CLOTH, 0.5); }, plain(CLOTH, 0.2)));
    const cord = Array.from({ length: 24 }, (_v, i) => at(i / 24 * TAU, 1.036, 0.0030));
    attach(to, tube(cord, 96, 12, () => 0.0046, true), GOLD, hang, plain(CLOTH));
    // The cord's knot, and its two ends.
    const front = at(0.0, 1.036, 0.007), first = rig.id.get("spine_01")!;
    /** Shares a point along one loose chain by how far down it lies, from 0 to 1. */
    const down = (name: string, far: (x: number, y: number) => number, n: number): Hang => (x, y, _z, _u, _v, load) => { const t = clamp(far(x, y), 0, 1), root = smoothstep(0, 0.16, t); load.add(first, 1 - root); for (let k = 0; k < n; k++) { const w = k === 0 ? 1 - smoothstep(0.7 / n, 1.3 / n, t) : smoothstep((k - 0.3) / n, (k + 0.3) / n, t) * (k + 1 < n ? 1 - smoothstep((k + 0.7) / n, (k + 1.3) / n, t) : 1); load.add(rig.id.get(`${name}_${k}`)!, root * w); } };
    attach(to, ballOf(front, 0.0085, 0.95), GOLD, hang, plain(CLOTH));
    for (const s of [1, -1]) {
        const hang = down("cord" + (s > 0 ? 0 : 1), (_x, y) => (front.y - y) / 0.080, 2);
        const pts = [front.clone(), front.clone().add(new Vector3(s * 0.010, -0.022, 0.006)), front.clone().add(new Vector3(s * 0.013, -0.050, 0.010))];
        attach(to, tube(pts, 14, 10, () => 0.0032), GOLD, hang, plain(CLOTH));
        attach(to, lock([pts[2], pts[2].clone().add(new Vector3(s * 0.001, -0.014, 0.002)), pts[2].clone().add(new Vector3(s * 0.002, -0.030, 0.004))], 10, (t) => 0.007 + 0.007 * t, (t) => 0.007 + 0.006 * t, () => new Vector3(0, 0, 1)), RED, hang, plain(CLOTH));
    }
    // The bow at her back.
    const back = at(Math.PI, BACK, 0.010), spine = on(rig.id.get("spine_01")!);
    bow(to, back, new Vector3(0, 0.10, -1).normalize(), new Vector3(0, 1, 0), WIDE, TAIL, spine, RED, (loop, s) => { const i = s > 0 ? 0 : 1; return loop ? down("bow" + i, (x) => Math.abs(x) / (WIDE * 1.1), 2) : down("bowtail" + i, (_x, y) => (back.y - y) / TAIL, 3); });
}

function bell(rig: Rig, fig: Figure, to: Sculpt): void {
    const carry = flesh(rig, fig), hang: Hang = (x, y, z, _u, _v, load) => { carry(x, y, z, (b, s) => load.add(b, s)); };
    const tilt = (a: number): number => 1.4045 - 0.012 * Math.cos(a), band = (u: number, v: number): Vector3 => { const a = u * TAU, y = tilt(a) + (v - 0.5) * 0.013; return rim(a, y, 0.0068, fig.core); };
    attach(to, shell(56, 4, band, 0.0026, true), RED, hang, plain(CLOTH));
    const top = rim(0, tilt(0) - 0.004, 0.012, fig.core), r = 0.0155, mid = top.clone().add(new Vector3(0, -r - 0.0005, 0.0065)), stiff: Hang = (_x, _y, _z, _u, _v, load) => { carry(top.x, top.y, top.z - 0.01, (b, s) => load.add(b, s)); };
    attach(to, ballOf(mid, r, 0.98, 40, 24), GOLD, stiff, plain(GEAR));
    attach(to, tube(Array.from({ length: 16 }, (_v, i) => { const a = i / 16 * TAU; return mid.clone().add(new Vector3(Math.sin(a) * r * 1.01, 0.0010, Math.cos(a) * r * 1.01)); }), 48, 8, () => 0.0013, true), GOLD, stiff, plain(GEAR, 0.7));
    // The slit in its lower half, and the hole it ends in.
    const onBell = (a: number, b: number): Vector3 => mid.clone().add(new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(r * 1.0));
    attach(to, tube([-0.30, -0.6, -0.9, -1.2].map((b) => onBell(0, b)), 12, 8, () => 0.0011), DARK, stiff, plain(CLOTH));
    attach(to, ballOf(onBell(0, -0.30), 0.0024), DARK, stiff, plain(CLOTH));
}

export function buildOutfit(rig: Rig, fig: Figure, to: Sculpt): void {
    skirt(rig, to);
    for (const side of [1, -1]) { sleeve(rig, fig, to, side); }
    sash(rig, fig, to);
    bell(rig, fig, to);
}
