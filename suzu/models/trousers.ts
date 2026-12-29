import { Vector3 } from "three";
import { CLOTH } from "../src/player/toon";
import { Figure, LEG, flesh, trunk } from "./figure";
import { Field, carve, grid, melt, slope } from "./form";
import { Hang, SLATE, TAU, attach, plain } from "./kit";
import { Rig } from "./rig";
import { Sculpt, Stamp, clamp, mix, smoothstep, trim } from "./sculpt";
import { even, reach } from "./wrap";

/** Her trousers as a solid, with which bones carry it. Everything strapped to her hips and legs is laid on this surface and carried the same way, so that it hugs them however she moves. */
export type Trousers = {
    field: Field;
    /** Moves a point to `out` metres outside the cloth. */
    onto: (p: Vector3, out: number) => Vector3;
    /** A place on the cloth at a height, seen from the middle of her hips. `a` is 0 in front and turns to her left. */
    hip: (a: number, y: number, out: number) => Vector3;
    /** A place on her left leg, seen from its middle: `a` is 0 in front and turns outward. */
    leg: (a: number, y: number, out: number) => Vector3;
    hang: Hang;
    /** The way round a leg at a point of the cloth, 0 in front and turning outward: what its drawing goes by. */
    round: (x: number, y: number, z: number) => number;
};

/** Cloth over skin. Inside the boots it is drawn in. */
const GROW = 0.0015;
/** Height of the crotch, and from where on up the thighs shrink away into the hips. */
const CROTCH = 0.873, THIGH_TOP = 0.875;
/** The trousers are cut off out of sight: inside the boots and under the belt. */
const LOW = 0.352, HIGH = 0.996;
const KNEE = 0.512;

const wide = even(LEG, 1, 0.016), fore = even(LEG, 2, 0.016), rear = even(LEG, 3, 0.016), sway = even(LEG, 4, 0.016);

/** Creases in the hollow of the knee, in metres outward. */
function creased(y: number, a: number): number {
    const behind = smoothstep(0.30, -0.75, Math.cos(a)), line = (at: number, soft: number): number => Math.exp(-((y - at) * (y - at)) / (soft * soft));
    const slant = 0.010 * Math.sin(a);
    return behind * (0.0032 * line(0.549 + slant, 0.0075) - 0.0022 * line(0.534 + slant, 0.0065) + 0.0024 * line(0.521 - slant, 0.0070) - 0.0012 * line(0.507 - slant, 0.0080));
}

export function trousersOf(rig: Rig, fig: Figure): Trousers {
    const id = (n: string): number => rig.id.get(n)!, hipAt = fig.bone(1, 0.905), kneeAt = fig.bone(1, KNEE), low = fig.bone(1, 0.122);
    const midX = (y: number): number => (y > KNEE ? mix(kneeAt.x, hipAt.x, (y - KNEE) / (hipAt.y - KNEE)) : mix(low.x, kneeAt.x, (y - low.y) / (KNEE - low.y))) + sway(y);
    const midZ = (y: number): number => y > KNEE ? mix(kneeAt.z, hipAt.z, (y - KNEE) / (hipAt.y - KNEE)) : mix(low.z, kneeAt.z, (y - low.y) / (KNEE - low.y));
    const legGap = (ax: number, y: number, z: number): number => {
        const yy = Math.min(y, 0.92), u = ax - midX(yy), v = z - midZ(yy), grow = GROW - 0.006 * smoothstep(0.386, 0.366, y), w = wide(yy) + grow, d = (v > 0 ? fore(yy) : rear(yy)) + grow;
        const p = u / w, q = v / d, l = Math.sqrt(p * p + q * q), g = Math.sqrt(p * p / (w * w) + q * q / (d * d));
        const gap = (g < 1e-6 ? -Math.min(w, d) : l * (l - 1) / g) - (y < 0.60 && y > 0.46 ? creased(y, Math.atan2(p, q)) : 0);
        return y > THIGH_TOP ? gap + 7 * (y - THIGH_TOP) * (y - THIGH_TOP) : gap;
    };
    const field: Field = (x, y, z) => {
        const ax = Math.abs(x), legs = legGap(ax, y, z);
        if (y < 0.82) { return legs; }
        // Between the thighs the hips end in a soft keel.
        const hips = -melt(-(trunk(x, y, z) - GROW), y - CROTCH, 0.050);
        return melt(hips, legs, 0.018);
    };
    const n = new Vector3();
    const onto = (p: Vector3, out: number): Vector3 => {
        const q = p.clone();
        for (let i = 0; i < 6; i++) { const h = field(q.x, q.y, q.z) - out; if (Math.abs(h) < 0.00002) { break; } slope(field, q.x, q.y, q.z, n); q.addScaledVector(n, -h); }
        return q;
    };
    const hip = (a: number, y: number, out: number): Vector3 => {
        const s = Math.sin(a), c = Math.cos(a), z0 = 0.022;
        let lo = 0.04, hi = 0.26;
        for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (field(s * m, y, z0 + c * m) < out) { lo = m; } else { hi = m; } }
        return new Vector3(s * lo, y, z0 + c * lo);
    };
    const leg = (a: number, y: number, out: number): Vector3 => {
        // Not past the middle of her, where the other thigh begins.
        const way = Math.sin(a), most = way < 0 ? Math.min(0.13, -midX(y) / way) : 0.13;
        return reach(field, new Vector3(midX(y), y, midZ(y)), new Vector3(way, 0, Math.cos(a)), out, most);
    };
    const bones = [["thigh_l", "calf_l", "knee_l_0", "knee_l_1"], ["thigh_r", "calf_r", "knee_r_0", "knee_r_1"]].map((l: string[]) => l.map((k: string) => id(k))), pelvis = id("pelvis");
    const hang: Hang = (x, y, z, _u, _v, load) => {
        // The bend runs aslant: high in front of the knee, low behind the hip. That keeps the knee and the seat round when they fold.
        const back = z - hipAt.z, hipLine = 0.868 + clamp(0.40 * back, -0.045, 0.035), thigh = smoothstep(hipLine + 0.055, hipLine - 0.055, y);
        // From thigh to shin by way of the knee's own bones, so that the leg keeps its thickness when it folds.
        const behind = z - midZ(y), kneeLine = KNEE + 0.004 + clamp(0.40 * behind, -0.016, 0.022), down = clamp((kneeLine + 0.062 - y) / 0.124, 0, 1);
        const calf = smoothstep(0.44, 1, down), upper = 1 - smoothstep(0, 0.56, down), knee = Math.max(0, 1 - calf - upper);
        // The hollow behind it takes the lower end of the thigh and the top of the calf along, so that they run into each other in one line.
        const far = (y - 0.508) / 0.053, hollow = smoothstep(-0.004, -0.040, behind) * smoothstep(0.02, 0.98, Math.exp(-far * far)), rest = 1 - hollow;
        const seam = mix(0.0015, 0.034, smoothstep(CROTCH - 0.006, 0.915, y)), left = smoothstep(-seam, seam, x);
        load.add(pelvis, 1 - thigh);
        for (const [side, share] of [[0, left], [1, 1 - left]]) { const s = thigh * share, b = bones[side]; load.add(b[0], s * upper * rest); load.add(b[1], s * calf * rest); load.add(b[2], s * knee * rest); load.add(b[3], s * hollow); }
    };
    const round = (x: number, y: number, z: number): number => {
        const yy = clamp(y, 0.35, 0.92), v = z - midZ(yy);
        return Math.atan2((Math.abs(x) - midX(yy)) / wide(yy), v / (v > 0 ? fore(yy) : rear(yy)));
    };
    return { field, onto, hip, leg, hang, round };
}

/** Where the trousers lie on the sheet: `a` from -pi to pi across, heights from FOOT to HEAD up it. `tools/legs_prints.py` paints them there. */
const SHEET = 2048, LEFT = 32, ACROSS = 1088, FOOT = 0.375, HEAD = 1.015, TALL = 1792;
function place(a: number, y: number): [number, number] { return [(LEFT + (a / TAU + 0.5) * ACROSS) / SHEET, 1 - (HEAD - y) / (HEAD - FOOT) * TALL / SHEET]; }

/** Gives every point its place on the sheet. Triangles that reach across the line behind the leg get corners of their own beyond the edge. */
function laid(s: Stamp, t: Trousers): Stamp {
    const n = s.position.length / 3, a: number[] = [], over = new Map<number, number>();
    for (let i = 0; i < n; i++) {
        const w = t.round(s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]), [u, v] = place(w, s.position[i * 3 + 1]);
        a.push(w); s.uv[i * 2] = u; s.uv[i * 2 + 1] = v;
    }
    for (let k = 0; k < s.index.length; k += 3) {
        const c = [s.index[k], s.index[k + 1], s.index[k + 2]];
        if (Math.max(a[c[0]], a[c[1]], a[c[2]]) - Math.min(a[c[0]], a[c[1]], a[c[2]]) < Math.PI) { continue; }
        for (let q = 0; q < 3; q++) {
            const i = c[q];
            if (a[i] > 0) { continue; }
            let j = over.get(i);
            if (j === undefined) {
                j = s.position.length / 3;
                over.set(i, j);
                for (let e = 0; e < 3; e++) { s.position.push(s.position[i * 3 + e]); s.normal.push(s.normal[i * 3 + e]); }
                s.uv.push(s.uv[i * 2] + ACROSS / SHEET, s.uv[i * 2 + 1]);
            }
            s.index[k + q] = j;
        }
    }
    return s;
}

/** Height of the waistband's top edge: lower in front than at the sides. */
export function waist(a: number): number { return 1.0135 + 0.0125 * (1 - Math.cos(a)) * (Math.cos(a) > 0 ? 1 : 0.6) - (Math.cos(a) > 0 ? 0 : -0.005); }

export async function buildTrousers(rig: Rig, fig: Figure, t: Trousers, to: Sculpt): Promise<void> {
    const cloth = await carve(t.field, new Vector3(-0.166, LOW, -0.098), new Vector3(0.166, HIGH, 0.124), 0.0085);
    // The box cuts the solid open above and below: its flat ends are not cloth.
    const open = trim(cloth, (_x, y, _z) => y > LOW + 0.004 && y < HIGH - 0.004);
    attach(to, laid(open, t), SLATE, t.hang, (p) => { const u = p.u, v = p.v; plain(CLOTH)(p); void u; void v; });
    // The waistband above the belt, with its edge folded in. It is carried like the skin under it, which ends at 0.972 m, so that it covers that edge however she bends.
    const carry = flesh(rig, fig), waistband: Hang = (x, y, z, _u, _v, load) => { carry(x, y, z, (b, s) => load.add(b, s)); };
    const band = grid(72, 5, (u, v) => {
        const a = u * TAU, top = waist(a), row = v * 5;
        if (row > 3.5) { return t.hip(a, top - (row > 4.5 ? 0.010 : 0.0004), row > 4.5 ? -0.0030 : 0.0004); }
        return t.hip(a, mix(0.978, top - 0.0012, row / 3), 0.0024);
    }, true);
    attach(to, band, SLATE, waistband, (p) => {
        plain(CLOTH)(p);
        
    });
}
