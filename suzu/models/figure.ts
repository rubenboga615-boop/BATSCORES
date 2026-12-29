import { Vector3 } from "three";
import { Field, ball, melt, slope, table } from "./form";
import { quick } from "./kit";
import { Rig } from "./rig";
import { clamp, mix, smoothstep } from "./sculpt";

/**
 * The body under everything she wears, given as distances (negative inside, metres, bound pose). Measured on the reference drawings. Every part is laid
 * over these shapes, so all of them fit each other: change them here or nowhere.
 */

// Height, half width, depth in front, depth behind, middle from front to back.
const TORSO = [
    [0.8400, 0.1545, 0.0870, 0.0950, 0.0200],
    [0.9000, 0.1490, 0.0900, 0.1040, 0.0200],
    [0.9500, 0.1395, 0.0890, 0.0980, 0.0220],
    [1.0000, 0.1290, 0.0850, 0.0860, 0.0250],
    [1.0450, 0.1180, 0.0780, 0.0730, 0.0290],
    [1.0900, 0.1000, 0.0770, 0.0650, 0.0310],
    [1.1350, 0.0868, 0.0770, 0.0630, 0.0310],
    [1.1700, 0.0890, 0.0790, 0.0670, 0.0290],
    [1.2100, 0.1000, 0.0790, 0.0750, 0.0240],
    [1.2600, 0.1100, 0.0790, 0.0810, 0.0160],
    [1.3100, 0.1075, 0.0720, 0.0840, 0.0060],
    [1.3500, 0.0860, 0.0600, 0.0720, -0.0060],
    [1.3850, 0.0530, 0.0440, 0.0530, -0.0150],
    [1.4050, 0.0320, 0.0320, 0.0410, -0.0160],
];
const wide = quick(TORSO, 1), fore = quick(TORSO, 2), rear = quick(TORSO, 3), mid = quick(TORSO, 4);
const LOWEST = 0.840, HIGHEST = 1.405;

/** The trunk without arms, legs or neck. */
export const trunk: Field = (x, y, z) => {
    const yy = clamp(y, LOWEST, HIGHEST), w = wide(yy), z0 = mid(yy), q = z - z0, d = q > 0 ? fore(yy) : rear(yy);
    const a = x / w, b = q / d, l = Math.sqrt(a * a + b * b), g = Math.sqrt(a * a / (w * w) + b * b / (d * d));
    let out = g < 1e-6 ? -Math.min(w, d) : l * (l - 1) / g;
    if (y !== yy) { const o = Math.max(0, out); out = Math.sqrt(o * o + (y - yy) * (y - yy)) + Math.min(0, out); }
    const ax = Math.abs(x);
    out = melt(out, melt(ball(ax, y, z, 0.047, 1.260, 0.062, 0.056, 0.050, 0.048), ball(ax, y, z, 0.044, 1.300, 0.040, 0.060, 0.060, 0.046), 0.030), 0.045);
    // A soft furrow down the spine.
    if (q < 0) { out += 0.0034 * Math.exp(-(x * x) / 0.00016) * smoothstep(1.05, 1.11, y) * smoothstep(1.36, 1.28, y); }
    return out;
};

/** Distance to a line between two points. Leaves how far along it is in `along`. */
let along = 0;
function limb(x: number, y: number, z: number, a: Vector3, b: Vector3): number {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    along = t;
    return Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t);
}

// Metres down the arm from the shoulder joint, and its radius there.
const ARM = [[0, 0.0385], [0.03, 0.0392], [0.075, 0.0350], [0.13, 0.0315], [0.19, 0.0290], [0.240, 0.0282], [0.285, 0.0286], [0.35, 0.0248], [0.41, 0.0194], [0.44, 0.0166], [0.455, 0.0138], [0.466, 0.0108], [0.479, 0.0082]];
export const girth = quick(ARM, 1);

/** Height, half width, depth in front, depth behind of a bare leg, and how far it swings out from the straight line hip, knee, ankle. */
export const LEG = [
    [0.100, 0.0280, 0.0260, 0.0300, 0], [0.160, 0.0280, 0.0240, 0.0270, 0], [0.240, 0.0300, 0.0230, 0.0350, 0.0020], [0.320, 0.0375, 0.0245, 0.0500, 0.0060],
    [0.383, 0.0435, 0.0290, 0.0615, 0.0068], [0.400, 0.0451, 0.0310, 0.0632, 0.0075], [0.420, 0.0462, 0.0317, 0.0642, 0.0071], [0.440, 0.0458, 0.0327, 0.0645, 0.0068],
    [0.460, 0.0442, 0.0318, 0.0626, 0.0057], [0.480, 0.0419, 0.0317, 0.0595, 0.0029], [0.512, 0.0410, 0.0338, 0.0527, -0.0010], [0.540, 0.0426, 0.0382, 0.0492, -0.0052],
    [0.560, 0.0442, 0.0410, 0.0478, -0.0069], [0.580, 0.0448, 0.0444, 0.0476, -0.0066], [0.600, 0.0459, 0.0480, 0.0488, -0.0056], [0.620, 0.0472, 0.0530, 0.0512, -0.0039],
    [0.650, 0.0496, 0.0588, 0.0542, -0.0022], [0.680, 0.0536, 0.0648, 0.0570, -0.0002], [0.710, 0.0580, 0.0705, 0.0600, 0.0010], [0.740, 0.0622, 0.0748, 0.0635, 0.0018],
    [0.770, 0.0662, 0.0785, 0.0670, 0.0026], [0.810, 0.0691, 0.0828, 0.0745, 0.0024], [0.870, 0.0680, 0.0835, 0.0850, 0.0001], [0.900, 0.0660, 0.0820, 0.0870, -0.0010],
    [0.920, 0.0640, 0.0800, 0.0860, -0.0020],
];

export type Figure = {
    /** Trunk, shoulders, neck and both arms down to the wrists, melted together. */
    body: Field;
    /** The same without the arms. */
    core: Field;
    /** Moves a point to `out` metres outside `body`. */
    settle: (p: Vector3, out: number) => Vector3;
    /** Signed distance to the nearer arm, and how many metres down it from the shoulder joint. */
    arm: (x: number, y: number, z: number) => { gap: number; down: number };
    /** Where the joints of her left arm lie, bound: shoulder, elbow, wrist. The right one mirrors it. */
    shoulder: Vector3; elbow: Vector3; wrist: Vector3;
    /** A place on a leg: `side` 1 is her left. `a` runs round it, 0 in front and toward her left, `grow` metres outside the skin. */
    leg: (side: number, y: number, a: number, grow: number) => Vector3;
    /** The line down the middle of a leg at a height. */
    bone: (side: number, y: number) => Vector3;
};

/** The point `out` metres outside a solid, on the way `a` from its middle at a height. `a` is 0 in front and turns to her left. */
export function rim(a: number, y: number, out: number, body: Field = trunk): Vector3 {
    const s = Math.sin(a), c = Math.cos(a), z0 = mid(clamp(y, LOWEST, HIGHEST));
    let lo = 0.01, hi = 0.30;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (body(s * m, y, z0 + c * m) < 0) { lo = m; } else { hi = m; } }
    return new Vector3(s * (lo + out), y, z0 + c * (lo + out));
}

export function figureOf(rig: Rig): Figure {
    const at = (name: string): Vector3 => rig.bones.get(name)!.getWorldPosition(new Vector3());
    const shoulder = at("upperarm_l"), elbow = at("lowerarm_l"), wrist = at("hand_l"), end = wrist.clone().addScaledVector(wrist.clone().sub(elbow).normalize(), 0.012);
    const UP = shoulder.distanceTo(elbow), LOW = elbow.distanceTo(end), collar = new Vector3(0.022, 1.386, -0.026), tip = new Vector3(shoulder.x - 0.008, shoulder.y + 0.005, shoulder.z);
    const throat = new Vector3(0, 1.366, -0.014), nape = new Vector3(0, 1.472, 0.002);
    let down = 0;
    const armOf = (x: number, y: number, z: number): number => {
        const a = limb(x, y, z, shoulder, elbow), ta = along, b = limb(x, y, z, elbow, end), tb = along;
        down = a < b ? ta * UP : UP + tb * LOW;
        return melt(a - girth(ta * UP), b - girth(UP + tb * LOW), 0.012);
    };
    const core: Field = (x, y, z) => {
        const ax = Math.abs(x);
        let d = trunk(x, y, z);
        d = melt(d, limb(ax, y, z, collar, tip) - 0.0290, 0.036);
        const n = limb(x, y, z, throat, nape);
        return melt(d, n - mix(0.0350, 0.0305, smoothstep(0, 0.6, along)), 0.030);
    };
    const body: Field = (x, y, z) => melt(core(x, y, z), armOf(Math.abs(x), y, z), 0.026);
    const n = new Vector3();
    const settle = (p: Vector3, out: number): Vector3 => {
        const q = p.clone();
        for (let i = 0; i < 8; i++) { const h = body(q.x, q.y, q.z) - out; slope(body, q.x, q.y, q.z, n); q.addScaledVector(n, -h); }
        return q;
    };
    const hip = at("thigh_l"), knee = at("calf_l"), foot = at("foot_l");
    const bone = (side: number, y: number): Vector3 => {
        const p = y > knee.y ? knee.clone().lerp(hip, (y - knee.y) / (hip.y - knee.y)) : foot.clone().lerp(knee, (y - foot.y) / (knee.y - foot.y));
        p.x *= side;
        return p;
    };
    const leg = (side: number, y: number, a: number, grow: number): Vector3 => {
        const c = bone(side, y), s = Math.sin(a), f = Math.cos(a);
        return c.add(new Vector3(s * (table(LEG, y, 1) + grow) + side * table(LEG, y, 4), 0, f * (table(LEG, y, f > 0 ? 2 : 3) + grow)));
    };
    return { body, core, settle, arm: (x, y, z) => { const gap = armOf(Math.abs(x), y, z); return { gap, down }; }, shoulder, elbow, wrist, leg, bone };
}

/* ---------- which bones carry it ---------- */

/** Weights of the skin, and of anything that lies tight on it, for a point of trunk, neck or arm. */
export function flesh(rig: Rig, f: Figure): (x: number, y: number, z: number, add: (bone: number, share: number) => void) => void {
    const j = (name: string): number => { const k = rig.id.get(name); if (k === undefined) { throw new Error("no joint " + name); } return k; };
    const spine = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head"].map((s: string) => j(s)), levels = [1.010, 1.105, 1.220, 1.364, 1.446];
    const clav = [j("clavicle_l"), j("clavicle_r")], up = [j("upperarm_l"), j("upperarm_r")], low = [j("lowerarm_l"), j("lowerarm_r")], palm = [j("hand_l"), j("hand_r")];
    const UP = f.shoulder.distanceTo(f.elbow), WR = UP + f.elbow.distanceTo(f.wrist);
    return (x, y, z, add) => {
        const { gap, down } = f.arm(x, y, z), k = x >= 0 ? 0 : 1;
        // Behind the armpit the arm's pull fades over a wide band, or the cloth there folds over itself when she reaches forward.
        const pit = smoothstep(1.350, 1.300, y) * smoothstep(0.012, -0.040, z), share = smoothstep(mix(0.020, 0.056, pit), mix(-0.018, -0.034, pit), gap - f.core(x, y, z));
        const bent = smoothstep(UP - 0.028, UP + 0.028, down), wrist = smoothstep(WR - 0.012, WR + 0.015, down);
        add(up[k], share * (1 - bent)); add(low[k], share * bent * (1 - wrist)); add(palm[k], share * wrist);
        if (share > 0.999) { return; }
        const shoulder = smoothstep(0.034, 0.100, Math.abs(x)) * smoothstep(1.262, 1.338, y) * 0.72;
        for (let i = 0; i < spine.length; i++) {
            const soft = i === 4 || i === 3 ? 0.028 : 0.045, from = i === 0 ? 1 : smoothstep(levels[i - 1] - soft, levels[i - 1] + soft, y), to = i === 5 ? 1 : 1 - smoothstep(levels[i] - soft, levels[i] + soft, y);
            add(spine[i], Math.min(from, to) * (1 - share) * (1 - shoulder));
        }
        add(clav[k], shoulder * (1 - share));
    };
}
