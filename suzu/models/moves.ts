import { AnimationClip } from "three";
import { setAnimationMarkers } from "clay";
import { ALL, ANKLE, BALL, Body, DEG, Figure, Foot, HIP, HIP_AHEAD, Hand, TORSO, UPPER, ankleOf, mix, through, wave } from "./poser";
import { footfall, poses } from "./gait";
import { GAITS } from "./gaits";
import { REAL, realClips } from "./real";
import { Rig, SHIN, THIGH } from "./rig";
import { BEAT, DESK } from "../src/player/measures";

/** How the pilot moves: `pilotClips(rig)` returns her clips. See poser.ts for what a pose is. */

function hand(p: number[], fingers: number[], palm: number[], elbow: number[], curl: number, gun = 0): Hand { return { p, fingers, palm, elbow, curl, gun }; }
/** The same for the other side of her. */
function mirror(h: Hand): Hand { const m = (v: number[]): number[] => [-v[0], v[1], v[2]]; return { p: m(h.p), fingers: m(h.fingers), palm: m(h.palm), elbow: m(h.elbow), curl: h.curl, gun: h.gun }; }

/* ---------- standing ---------- */

/** Length of the whole loop. She breathes twice in it, shifts her weight across to the other hip and back, and looks round to either side. */
const REST = 8;
/** Her weight rests on her left hip. The right knee is easy and that foot a little ahead and turned out. */
const STAND: Foot[] = [
    { p: [0.074, ANKLE, -0.034], heel: 0, out: 7, toes: 0 },
    { p: [-0.092, ANKLE, 0.012], heel: 0, out: 15, toes: 0 },
];
const EASY = hand([0.250, 0.908, -0.004], [0.10, -1, 0.10], [-0.95, -0.10, -0.25], [0.25, -0.1, -1], 0.22);
const LOOK_AT = [0, 1.3, 2.1, 3.5, 4.3, 5.2, 5.9, 7.1, 8], LOOK = [[0, 0, 0], [0, 0, 0], [0, 17, 2], [-1, 15, 2], [1, 1, 0], [1, 0, 0], [-3, -15, -2], [-3, -13, -2], [0, 0, 0]];

function idle(t: number): Body {
    const k = t / REST, breath = wave(k * 2 - 0.2), over = 0.5 - 0.5 * Math.cos(k * Math.PI * 2), slow = wave(k), small = wave(k * 3 + 0.1), look = through(LOOK_AT, LOOK, t);
    const away = mirror(EASY);
    return {
        hips: [mix(0.020, -0.030, over), -0.0065 + 0.0024 * breath - 0.006 * Math.sin(k * Math.PI * 4) * Math.sin(k * Math.PI * 4), 0.004 * slow],
        pelvis: [-1, mix(3, -5, over), mix(3.0, -4.0, over)],
        chest: [-1.6 - 1.8 * breath, mix(0, -2, over) + look[1] * 0.22, mix(-2.2, 3.4, over)],
        head: [1.0 + 0.8 * breath + 0.4 * small + look[0], look[1], mix(1.0, -1.2, over) + look[2]],
        left: { ...EASY, p: [EASY.p[0] + mix(0.020, 0.008, over), EASY.p[1] + 0.006 * breath + 0.010 * over, EASY.p[2] + 0.018 * slow], curl: EASY.curl - 0.05 * over + 0.02 * small },
        right: { ...away, p: [away.p[0] - mix(0.028, 0.020, over), away.p[1] + 0.006 * breath + 0.010 * (1 - over), away.p[2] + 0.026 - 0.012 * slow], curl: away.curl + 0.05 * over - 0.02 * small },
        feet: STAND,
    };
}

/* ---------- moves written as keys ---------- */

type Key = { t: number; chest: number[]; head: number[]; left: Hand; right: Hand; hips: number[]; pelvis: number[]; feet: Foot[] };

function flatten(k: Key): number[] {
    const out = [...k.hips, ...k.pelvis, ...k.chest, ...k.head];
    for (const h of [k.left, k.right]) { for (const x of [...h.p, ...h.fingers, ...h.palm, ...h.elbow, h.curl, h.gun ?? 0]) { out.push(x); } }
    for (const f of k.feet) { for (const x of [...f.p, f.heel, f.out, f.toes]) { out.push(x); } }
    return out;
}

/** Reads a pose from keys. The head and the fingers follow the body by a breath, which keeps the movement from looking mechanical. */
function keyed(keys: Key[]): (t: number) => Body {
    const times = keys.map((k: Key) => k.t), rows = keys.map((k: Key) => flatten(k)), end = times[times.length - 1];
    return (t: number): Body => {
        const v = through(times, rows, t), slow = through(times, rows, t >= end ? end : Math.max(0, t - 0.035 * Math.min(1, (end - t) / 0.15)));
        const three = (r: number[], i: number): number[] => [r[i], r[i + 1], r[i + 2]];
        const arm = (i: number): Hand => ({ p: three(v, i), fingers: three(slow, i + 3), palm: three(slow, i + 6), elbow: three(v, i + 9), curl: slow[i + 12], gun: v[i + 13] });
        const foot = (i: number): Foot => ({ p: three(v, i), heel: v[i + 3], out: v[i + 4], toes: v[i + 5] });
        return { hips: three(v, 0), pelvis: three(v, 3), chest: three(v, 6), head: three(slow, 9), left: arm(12), right: arm(26), feet: [foot(40), foot(46)] };
    };
}

/** A key halfway between two others, but with these feet. */
function between(a: Key, b: Key, feet: Foot[]): Key {
    const half = (p: number[], q: number[]): number[] => p.map((v: number, i: number) => (v + q[i]) / 2);
    const arm = (p: Hand, q: Hand): Hand => ({ p: half(p.p, q.p), fingers: half(p.fingers, q.fingers), palm: half(p.palm, q.palm), elbow: half(p.elbow, q.elbow), curl: (p.curl + q.curl) / 2 });
    return { t: (a.t + b.t) / 2, chest: half(a.chest, b.chest), head: half(a.head, b.head), hips: half(a.hips, b.hips), pelvis: half(a.pelvis, b.pelvis), feet, left: arm(a.left, b.left), right: arm(a.right, b.right) };
}

/** Her standing feet with the heels up by `heel` degrees, over the same spots, `lift` off the ground. */
function tiptoe(heel: number, lift: number, toes: number): Foot[] {
    return STAND.map((f: Foot): Foot => {
        const a = ankleOf(BALL + lift, 0, heel), flat = ankleOf(BALL, 0, 0), turn = f.out * DEG, on = a[1] - flat[1];
        return { p: [f.p[0] + Math.sin(turn) * on * (f.p[0] > 0 ? 1 : -1), a[0], f.p[2] + Math.cos(turn) * on], heel, out: f.out, toes };
    });
}
/** A foot with its ball on the ground at `x`, `z` and the heel up by `heel` degrees. */
function onBall(x: number, z: number, heel: number, out: number): Foot {
    const a = ankleOf(BALL, 0, heel), turn = out * DEG;
    return { p: [x + Math.sin(turn) * a[1] * (x > 0 ? 1 : -1), a[0], z + Math.cos(turn) * a[1]], heel, out, toes: 0 };
}
/** Feet on their way from one stance to another, `k` of the way there and `lift` off the ground: left, right. */
function moving(a: Foot[], b: Foot[], k: number[], lift: number[]): Foot[] {
    return a.map((f: Foot, i: number): Foot => ({
        p: [mix(f.p[0], b[i].p[0], k[i]), mix(f.p[1], b[i].p[1], k[i]) + lift[i], mix(f.p[2], b[i].p[2], k[i])], heel: mix(f.heel, b[i].heel, k[i]) + lift[i] * 260, out: mix(f.out, b[i].out, k[i]), toes: mix(f.toes, b[i].toes, k[i]) + lift[i] * 120,
    }));
}
/** A leg in the air: thigh forward and knee bent, in degrees, with the toes pointed. */
function air(side: number, drop: number, thigh: number, knee: number, point: number, toes: number): Foot {
    const a = thigh * DEG, b = (thigh - knee) * DEG;
    return { p: [side * 0.058, HIP + drop - Math.cos(a) * THIGH - Math.cos(b) * SHIN, HIP_AHEAD + Math.sin(a) * THIGH + Math.sin(b) * SHIN], heel: point, out: 3, toes };
}

/** Side-on to aim: the left foot ahead, the right one behind and turned out. */
const AIMING: Foot[] = [onBall(0.070, 0.270, 0, 2), onBall(-0.150, -0.085, 0, 48)];
/** The right foot ahead, to stand behind a shield. */
const GUARDING: Foot[] = [onBall(0.160, -0.100, 0, 40), onBall(-0.105, 0.270, 0, 4)];

export async function pilotClips(rig: Rig): Promise<AnimationClip[]> {
    const her = new Figure(rig), clips: AnimationClip[] = [], still = idle(0);

    clips.push(await her.clip("Idle_Loop", REST, 30, true, ALL, idle));

    for (const gait of GAITS) {
        const clip = await her.clip(gait.name, gait.cycle, Math.round(gait.cycle * 90) / gait.cycle, true, ALL, poses(gait).at);
        setAnimationMarkers(clip, [{ name: "left", time: footfall(gait, 1) }, { name: "right", time: footfall(gait, -1) }]);
        clips.push(clip);
    }

    /* ---------- laid over the others ---------- */
    // Only the difference from `Lean_None` counts, so the arms may hang anywhere.
    const over = (chest: number[], head: number[]) => (): Body => ({ ...still, hips: [0, 0, 0], pelvis: [0, 0, 0], chest, head });
    const none = over([0, 0, 0], [0, 0, 0]);
    clips.push(await her.clip("Lean_None", 1, 1, false, TORSO, none));
    clips.push(await her.clip("Lean_Ahead", 1, 1, false, TORSO, over([11, 0, 0], [3, 0, 0])));
    clips.push(await her.clip("Lean_Back", 1, 1, false, TORSO, over([-9, 0, 0], [4, 0, 0])));
    clips.push(await her.clip("Bank_None", 1, 1, false, TORSO, none));
    clips.push(await her.clip("Bank_Left", 1, 1, false, TORSO, over([0, 9, -5], [0, 19, 1])));
    clips.push(await her.clip("Bank_Right", 1, 1, false, TORSO, over([0, -9, 5], [0, -19, -1])));
    // Slow waves whose lengths share no step with her pace.
    clips.push(await her.clip("Drift", 9.7, 12, true, TORSO, (t: number): Body => {
        const k = t / 9.7, w = (n: number, at: number): number => wave(k * n + at);
        return over([0.9 * w(3, 0.1) + 0.5 * w(7, 0.6), 1.3 * w(2, 0.3) + 0.9 * w(5, 0.8), 0.8 * w(3, 0.7) + 0.5 * w(8, 0.2)], [1.2 * w(2, 0.9) + 0.6 * w(5, 0.4), 3.2 * w(1, 0.2) + 1.6 * w(3, 0.55), 0.9 * w(2, 0.45) + 0.5 * w(7, 0.1)])();
    }));

    /* ---------- jumps ---------- */
    const calm = { chest: still.chest, head: still.head, left: still.left, right: still.right, hips: still.hips, pelvis: still.pelvis, feet: STAND };
    const wing = hand([0.440, 1.105, -0.030], [0.85, -0.45, 0.10], [-0.40, -1, 0.05], [0.1, 0.15, -1], 0.16);
    const float = hand([0.485, 1.200, -0.040], [0.98, -0.18, 0.10], [-0.15, -1, 0.05], [0.1, 0.10, -1], 0.13);
    const fall: Key = { t: 0, chest: [4, 0, 0], head: [5, 0, 0], left: float, right: mirror(float), hips: [0, 0.004, 0], pelvis: [-2, 0, 1], feet: [air(1, 0.004, 27, 64, 44, 54), air(-1, 0.004, 35, 78, 42, 52)] };
    const swung = hand([0.300, 0.930, -0.140], [0.35, -0.90, -0.35], [-1, -0.3, 0.1], [0.4, 0.2, -0.9], 0.25);
    const crouch: Key = { t: 0, chest: [15, 0, 0], head: [4, 0, 0], left: swung, right: mirror(swung), hips: [0.004, -0.110, -0.020], pelvis: [8, 0, 0], feet: STAND };
    const pushed = hand([0.360, 1.060, 0.040], [0.65, -0.75, 0.10], [-0.7, -0.7, 0], [0.4, -0.2, -0.9], 0.18);
    const push: Key = { t: 0.083333, chest: [-5, 0, 0], head: [-6, 0, 0], left: pushed, right: mirror(pushed), hips: [0, 0.044, 0.010], pelvis: [-3, 0, 0], feet: tiptoe(46, 0, 0) };
    clips.push(await her.clip("Jump_Start", 1.333333, 30, false, ALL, keyed([
        crouch, between(crouch, push, tiptoe(21, 0, 0)), push,
        { ...fall, t: 0.20, chest: [-3, 0, 0], head: [-2, 0, 0], left: wing, right: mirror(wing), hips: [0, 0.020, 0.005], pelvis: [-5, 0, 1], feet: [air(1, 0.020, 20, 54, 56, 64), air(-1, 0.020, 28, 66, 54, 62)] },
        { ...fall, t: 0.38, chest: [2, 0, 0], head: [3, 0, 0], hips: [0, 0.008, 0], pelvis: [-5, 0, 1], feet: [air(1, 0.008, 24, 66, 62, 72), air(-1, 0.008, 34, 76, 58, 68)] },
        { ...fall, t: 0.80 },
        { ...fall, t: 1.333333 },
    ])));
    clips.push(await her.clip("Jump_Loop", 2.5, 30, true, ALL, (t: number): Body => {
        const a = wave(t / 2.5), b = wave(t / 2.5 + 0.25) - 1, arm = hand([float.p[0], float.p[1] + 0.012 * a, float.p[2] + 0.008 * b], [0.98, -0.18 - 0.10 * a, 0.10], float.palm, float.elbow, float.curl);
        return { ...fall, chest: [4 + b, 0, 0.8 * a], left: arm, right: mirror(arm), feet: [air(1, 0.004, 27 + 2 * a, 64 + 3 * a, 44, 54), air(-1, 0.004, 35 - 2 * a, 78 - 3 * a, 42, 52)] };
    }));
    const touch: Key = { ...fall, chest: [5, 0, 0], hips: [0, 0.006, 0], pelvis: [-1, 0, 0], feet: tiptoe(36, 0.010, 6) };
    const spread = hand([0.450, 1.120, 0.000], [0.95, -0.05, 0.15], [-0.05, -1, 0.1], [0.1, 0.10, -1], 0.14), low = hand([0.390, 0.990, 0.070], [0.80, -0.50, 0.25], [-0.4, -1, 0], [0.2, 0.05, -1], 0.16), back = hand([0.300, 0.935, 0.030], [0.35, -0.95, 0.20], [-0.9, -0.4, -0.2], [0.15, -0.1, -1], 0.19);
    const give: Key = { ...calm, t: 0.08, chest: [10, 0, 0], head: [5, 0, 0], left: spread, right: mirror(spread), hips: [0.004, -0.085, -0.020], pelvis: [6, 0, 0] };
    clips.push(await her.clip("Jump_Land", 1.266667, 30, false, ALL, keyed([
        touch, between(touch, give, tiptoe(14, 0, 0)), give,
        { ...calm, t: 0.20, chest: [17, 0, 0], head: [3, 0, 0], left: low, right: mirror(low), hips: [0.008, -0.142, -0.042], pelvis: [10, 0, 1] },
        { ...calm, t: 0.50, chest: [6, 0, -1], head: [3, 0, 0], left: back, right: mirror(back), hips: [0.013, -0.048, -0.014], pelvis: [3, 1, 2] },
        { t: 0.90, ...calm }, { t: 1.266667, ...calm },
    ])));

    /* ---------- phase dash ---------- */
    // Low and long, both arms swept back. It fades into running or standing by itself.
    const swept = hand([0.300, 1.140, -0.200], [0.30, -0.25, -0.92], [-0.60, -0.75, 0.05], [0.5, 0.7, -0.5], 0.10);
    const darting: Key = { t: 0, chest: [36, 0, 0], head: [8, 0, 0], left: swept, right: mirror(swept), hips: [0, -0.175, 0.060], pelvis: [20, 0, 0], feet: [onBall(0.080, 0.370, 0, 4), onBall(-0.095, -0.400, 62, 8)] };
    clips.push(await her.clip("Dash", 0.60, 60, false, ALL, keyed([
        { ...darting, hips: [0, -0.100, 0.020], chest: [22, 0, 0], pelvis: [12, 0, 0], left: { ...swept, p: [0.320, 1.030, -0.170] }, right: mirror({ ...swept, p: [0.320, 1.030, -0.170] }), feet: moving(STAND, darting.feet, [0.45, 0.45], [0.03, 0.02]) },
        { ...darting, t: 0.07 }, { ...darting, t: 0.26 },
        { ...darting, t: 0.42, chest: [16, 0, 0], head: [2, 0, 0], hips: [0, -0.110, 0.020], pelvis: [9, 0, 0], left: back, right: mirror(back), feet: moving(darting.feet, STAND, [0.55, 0.55], [0.02, 0.05]) },
        { t: 0.60, ...calm },
    ]), true));

    /* ---------- pulse shot ---------- */
    // The pistol hangs on her left thigh, so her left hand draws it: side-on, arm out along her eyes, one shot, and back.
    const steady = hand([-0.285, 0.985, -0.085], [-0.40, -0.85, -0.10], [0.80, -0.45, -0.20], [-0.5, 0.1, -0.9], 0.34);
    const draw = hand([0.210, 0.873, 0.008], [-0.02, -0.96, 0.28], [-1, 0, 0], [0.35, 0.15, -0.95], 0.40, 1), aim = hand([0.062, 1.372, 0.515], [0, 0.0, 1], [-1, 0, 0], [0.45, -0.9, 0], 0.30, 1);
    const kick = hand([0.068, 1.420, 0.425], [0, 0.32, 0.95], [-1, 0, 0], [0.55, -0.8, 0], 0.30, 1);
    const aimed: Key = { t: 0, chest: [2, -36, 0], head: [2, -2, 0], left: aim, right: steady, hips: [0, -0.062, 0.030], pelvis: [2, -24, 0], feet: AIMING };
    clips.push(await her.clip("Shot", 1.05, 60, false, ALL, keyed([
        { t: 0, ...calm },
        { ...aimed, t: 0.09, chest: [7, 4, 3], head: [3, 0, 0], left: draw, hips: [0.010, -0.050, 0.004], pelvis: [4, 0, 0], feet: moving(STAND, AIMING, [0.45, 0.10], [0.04, 0]) },
        { ...aimed, t: 0.19 }, { ...aimed, t: BEAT.shot },
        { ...aimed, t: BEAT.shot + 0.045, chest: [-5, -40, 0], left: kick, hips: [0, -0.058, 0.004] },
        { ...aimed, t: BEAT.shot + 0.19 }, { ...aimed, t: 0.64 },
        { ...aimed, t: 0.80, chest: [3, -8, 1], head: [3, 0, 0], left: draw, hips: [0.012, -0.032, 0.004], pelvis: [2, -4, 1], feet: moving(AIMING, STAND, [0.60, 0.70], [0.03, 0.02]) },
        { t: 0.98, ...calm }, { t: 1.05, ...calm },
    ]), true));
    // Again, with her arm still out: only the kick, and the same way back.
    clips.push(await her.clip("Shot_Next", 1.05, 60, false, ALL, keyed([
        { ...aimed, t: 0 }, { ...aimed, t: BEAT.next },
        { ...aimed, t: BEAT.next + 0.045, chest: [-5, -40, 0], left: kick, hips: [0, -0.058, 0.004] },
        { ...aimed, t: BEAT.next + 0.19 }, { ...aimed, t: 0.64 },
        { ...aimed, t: 0.80, chest: [3, -8, 1], head: [3, 0, 0], left: draw, hips: [0.012, -0.032, 0.004], pelvis: [2, -4, 1], feet: moving(AIMING, STAND, [0.60, 0.70], [0.03, 0.02]) },
        { t: 0.98, ...calm }, { t: 1.05, ...calm },
    ]), true));
    clips.push(await her.clip("Run_Next", 0.80, 60, false, UPPER, keyed([
        { ...aimed, t: 0 }, { ...aimed, t: BEAT.next },
        { ...aimed, t: BEAT.next + 0.045, chest: [-3, -40, 0], left: kick }, { ...aimed, t: BEAT.next + 0.17 }, { ...aimed, t: 0.55 },
        { ...aimed, t: 0.70, chest: [6, -4, 0], left: draw }, { t: 0.80, ...calm },
    ]), true));
    clips.push(await her.clip("Run_Shot", 0.80, 60, false, UPPER, keyed([
        { t: 0, ...calm },
        { ...aimed, t: 0.09, chest: [10, 2, 0], left: draw }, { ...aimed, t: 0.19 }, { ...aimed, t: BEAT.shot },
        { ...aimed, t: BEAT.shot + 0.045, chest: [-3, -40, 0], left: kick }, { ...aimed, t: BEAT.shot + 0.17 }, { ...aimed, t: 0.55 },
        { ...aimed, t: 0.70, chest: [6, -4, 0], left: draw }, { t: 0.80, ...calm },
    ]), true));

    /* ---------- barrier ---------- */
    const gather = hand([-0.150, 1.120, 0.170], [0.55, 0.45, 0.60], [0.20, 0.10, 0.95], [-0.7, -0.5, -0.5], 0.35), palm = hand([-0.075, 1.330, 0.425], [0.02, 1, 0.10], [0, -0.06, 1], [-0.65, -0.75, 0], 0.03);
    const braced = hand([0.315, 1.010, -0.090], [0.35, -0.90, 0.05], [-0.85, -0.45, -0.2], [0.5, 0.1, -0.9], 0.30);
    const held: Key = { t: 0, chest: [6, 30, 0], head: [1, 3, 0], left: braced, right: palm, hips: [0, -0.095, 0.040], pelvis: [4, 20, 0], feet: GUARDING };
    clips.push(await her.clip("Guard", 1.75, 60, false, ALL, keyed([
        { t: 0, ...calm },
        { ...held, t: 0.09, chest: [2, -10, 0], head: [2, 0, 0], right: gather, hips: [0, -0.050, -0.012], pelvis: [2, -4, 0], feet: moving(STAND, GUARDING, [0.10, 0.45], [0, 0.05]) },
        { ...held, t: BEAT.guard }, { ...held, t: BEAT.guard + 0.08, hips: [0, -0.108, 0.024], chest: [2, 27, 0], right: { ...palm, p: [-0.080, 1.335, 0.392] } },
        { ...held, t: 0.50 }, { ...held, t: 1.36 },
        { ...held, t: 1.52, chest: [2, 6, 0], right: mirror(back), left: back, hips: [0, -0.040, 0.010], pelvis: [2, 5, 0], feet: moving(GUARDING, STAND, [0.55, 0.60], [0.02, 0.035]) },
        { t: 1.68, ...calm }, { t: 1.75, ...calm },
    ]), true));
    clips.push(await her.clip("Run_Guard", 0.85, 60, false, UPPER, keyed([
        { t: 0, ...calm }, { ...held, t: 0.09, chest: [8, -6, 0], right: gather }, { ...held, t: BEAT.guard }, { ...held, t: 0.55 }, { t: 0.85, ...calm },
    ]), true));

    /* ---------- the helm ---------- */
    // Both hands on the desk. `steer` leans her into a turn, and the fingers play over the keys.
    const helm = (steer: number) => (t: number): Body => {
        const k = t / 4, breath = wave(k), tap = Math.max(0, wave(k * 4)) * Math.max(0, wave(k + 0.1)), press = Math.max(0, wave(k * 4 + 0.35)) * Math.max(0, wave(k + 0.6));
        const reach = (s: number, up: number): Hand => hand([s * DESK.apart + steer * 0.050, DESK.high + 0.062 + 0.012 * up, DESK.ahead + 0.030 * steer * s], [-0.16 * s + 0.10 * steer, -0.20 + 0.10 * up, 1], [-0.10 * s, -1, -0.16], [0.75 * s, -0.55, -0.6], 0.13 + 0.05 * up);
        return {
            hips: [0.014 * steer, -0.010 + 0.002 * breath, 0.012], pelvis: [4, 3 * steer, 1.5 * steer], chest: [11 + 0.9 * breath, 7 * steer, -3 * steer], head: [-1 - 0.4 * breath, 11 * steer, 2 * steer],
            left: reach(1, tap), right: reach(-1, press), feet: [onBall(0.095, 0.070, 0, 6), onBall(-0.105, 0.045, 0, 10)],
        };
    };
    clips.push(await her.clip("Helm_Loop", 4, 30, true, ALL, helm(0)));
    clips.push(await her.clip("Helm_Left", 4, 30, true, ALL, helm(1)));
    clips.push(await her.clip("Helm_Right", 4, 30, true, ALL, helm(-1)));

    /* ---------- passing the time ---------- */
    // She pulls her left glove tight and tries the fingers.
    const offered = hand([0.075, 1.115, 0.235], [-0.62, 0.42, 0.66], [0.15, -0.80, 0.55], [0.75, -0.65, -0.3], 0.16), tug = hand([-0.045, 1.045, 0.185], [0.78, 0.42, 0.42], [0.10, 0.62, -0.78], [-0.75, -0.65, -0.2], 0.46), pulled = { ...tug, p: [-0.028, 1.018, 0.165] };
    const glove: Key = { t: 0, chest: [3, 3, -1], head: [15, 6, 2], left: offered, right: tug, hips: still.hips, pelvis: still.pelvis, feet: STAND };
    clips.push(await her.clip("Idle_Glove", 3.00, 60, false, ALL, keyed([
        { t: 0, ...calm }, { ...glove, t: 0.55 }, { ...glove, t: 0.80, right: pulled, chest: [2, 5, -1] }, { ...glove, t: 1.00, right: pulled },
        { ...glove, t: 1.40, right: { ...mirror(EASY), p: [-0.235, 0.950, 0.050] }, left: { ...offered, p: [0.110, 1.180, 0.290], curl: 0.62 } },
        { ...glove, t: 1.75, right: mirror(EASY), left: { ...offered, p: [0.110, 1.190, 0.295], curl: 0.04 }, head: [13, 8, 3] },
        { ...glove, t: 2.10, right: mirror(EASY), left: { ...offered, p: [0.125, 1.160, 0.270], curl: 0.20 }, head: [4, 4, 1] },
        { t: 2.75, ...calm }, { t: 3.00, ...calm },
    ]), true));
    // A look back over her shoulder.
    clips.push(await her.clip("Idle_Look", 3.20, 60, false, ALL, keyed([
        { t: 0, ...calm }, { ...calm, t: 0.50, chest: [-2, 24, 0], head: [1, 62, 3], pelvis: [-1, 9, 3] }, { ...calm, t: 2.10, chest: [-3, 26, 0], head: [0, 66, 5], pelvis: [-1, 10, 3] }, { t: 2.90, ...calm }, { t: 3.20, ...calm },
    ]), true));

    /* ---------- what a place invites her to ---------- */
    // Written for the game: a bench to sit on, blocks to climb, a crate to push, a beam to balance on, a ball, a bag to hit, people to greet.
    const H = (p: number[], f: number[], palm: number[], e: number[], c: number): Hand => hand(p, f, palm, e, c), both = (h: Hand): { left: Hand; right: Hand } => ({ left: h, right: mirror(h) });
    const SEATED: Foot[] = [{ p: [0.085, ANKLE, 0.385], heel: 0, out: 5, toes: 0 }, { p: [-0.080, ANKLE, 0.345], heel: 0, out: 8, toes: 0 }];
    const lap = H([0.135, 0.655, 0.235], [-0.45, -0.25, 0.85], [0.05, -1, -0.15], [0.7, -0.1, -0.7], 0.16);
    const seat: Key = { t: 0, chest: [2, 0, 0], head: [2, 0, 0], ...both(lap), hips: [0, -0.318, -0.020], pelvis: [-4, 0, 0], feet: SEATED };
    const reachBack = H([0.300, 0.760, -0.050], [0.25, -0.9, -0.25], [-0.5, -0.4, -0.75], [0.4, 0.3, -0.9], 0.15);
    const lowering: Key = { t: 0, chest: [26, 0, 0], head: [-6, 0, 0], ...both(reachBack), hips: [0, -0.185, 0.045], pelvis: [16, 0, 0], feet: SEATED };
    // Her feet stay; so standing before the bench she stands where her feet will be: the game puts her there.
    const before = STAND.map((f: Foot, i: number): Foot => ({ ...f, p: [f.p[0], f.p[1], SEATED[i].p[2]] })), up_: Key = { t: 0, ...calm, hips: [still.hips[0], still.hips[1], still.hips[2] + 0.365], feet: before };
    clips.push(await her.clip("Sit_Down", 1.10, 60, false, ALL, keyed([up_, { ...lowering, t: 0.50, hips: [0, -0.150, 0.215] }, { ...lowering, t: 0.74, hips: [0, -0.270, 0.050] }, { ...seat, t: 0.90, hips: [0, -0.326, -0.018], chest: [7, 0, 0] }, { ...seat, t: 1.10 }])));
    clips.push(await her.clip("Sit_Loop", 6, 30, true, ALL, (t: number): Body => {
        const k = t / 6, a = wave(k), b = wave(k * 2 + 0.1), swing = Math.max(0, wave(k * 2)) * 0.012;
        return { ...seat, chest: [2 - 1.2 * b, 3 * a, 1.2 * a], head: [1 + b, 14 * wave(k + 0.08), 3 * a], left: { ...lap, p: [lap.p[0], lap.p[1] + 0.003 * b, lap.p[2]] }, right: mirror({ ...lap, p: [lap.p[0], lap.p[1] + 0.003 * b, lap.p[2] + 0.004 * a] }), feet: [{ ...SEATED[0], toes: swing * 900 }, SEATED[1]] };
    }));
    clips.push(await her.clip("Sit_Up", 1.00, 60, false, ALL, keyed([{ ...seat, t: 0 }, { ...lowering, t: 0.34, chest: [30, 0, 0], hips: [0, -0.270, 0.090] }, { ...lowering, t: 0.58, chest: [18, 0, 0], hips: [0, -0.110, 0.290], ...both(back) }, { ...up_, t: 0.90 }, { ...up_, t: 1.00 }])));

    // Climbing. Places are in the world, from where she stood; `up` and `on` say where the game has carried her by then (see Geste.MONTEES in game/geste.gd).
    type Rise = { t: number; up: number; on: number; key: Omit<Key, "t" | "feet" | "left" | "right">; hands: number[][]; curl: number; feet: Foot[] };
    const climb = (rows: Rise[]): Key[] => rows.map((r: Rise): Key => {
        const h = (p: number[], side: number): Hand => { const at = [side * p[0], p[1] - r.up, p[2] - r.on], g = p[3]; return side > 0 ? H(at, g ? [-0.15, 0.10, 1] : [0.2, -0.9, 0.25], g ? [0, -1, 0.1] : [-0.9, -0.3, -0.1], [0.8, 0.15, -0.6], r.curl) : mirror(H([-at[0], at[1], at[2]], g ? [-0.15, 0.10, 1] : [0.2, -0.9, 0.25], g ? [0, -1, 0.1] : [-0.9, -0.3, -0.1], [0.8, 0.15, -0.6], r.curl)); };
        return { t: r.t, ...r.key, left: h(r.hands[0], 1), right: h(r.hands[1], -1), feet: r.feet.map((f: Foot): Foot => ({ ...f, p: [f.p[0], f.p[1] - r.up, f.p[2] - r.on] })) };
    });
    const sole_ = (x: number, y: number, z: number, heel = 0): Foot => ({ p: [x, y + (heel ? ankleOf(BALL, 0, heel)[0] : ANKLE), z], heel, out: x > 0 ? 6 : 10, toes: 0 });
    const still_ = { chest: still.chest, head: still.head, hips: still.hips, pelvis: still.pelvis };
    const HIGH = 1.0, LEDGE = 0.36;
    clips.push(await her.clip("Climb_High", 1.45, 60, false, ALL, keyed([{ t: 0, ...calm }, ...climb([
        { t: 0.20, up: 0, on: 0, curl: 0.10, hands: [[0.200, 1.120, 0.300, 1], [0.200, 1.140, 0.300, 1]], key: { chest: [14, 0, 0], head: [-4, 0, 0], hips: [0, -0.130, -0.020], pelvis: [8, 0, 0] }, feet: STAND },
        { t: 0.42, up: 0.20, on: 0.04, curl: 0.06, hands: [[0.210, HIGH + 0.02, LEDGE + 0.06, 1], [0.210, HIGH + 0.02, LEDGE + 0.06, 1]], key: { chest: [20, 0, 0], head: [-8, 0, 0], hips: [0, -0.020, -0.030], pelvis: [10, 0, 0] }, feet: [sole_(0.08, 0.16, -0.08, 45), sole_(-0.08, 0.12, -0.12, 50)] },
        { t: 0.66, up: 0.56, on: 0.12, curl: 0.05, hands: [[0.215, HIGH + 0.02, LEDGE + 0.08, 1], [0.215, HIGH + 0.02, LEDGE + 0.08, 1]], key: { chest: [40, -4, 0], head: [-14, 0, 0], hips: [0, -0.030, -0.080], pelvis: [22, 0, 2] }, feet: [sole_(0.09, 0.40, -0.12, 50), sole_(-0.13, 0.82, 0.22, 25)] },
        { t: 0.86, up: 0.80, on: 0.26, curl: 0.05, hands: [[0.210, HIGH + 0.02, LEDGE + 0.12, 1], [0.230, HIGH + 0.04, LEDGE + 0.10, 1]], key: { chest: [44, -5, 0], head: [-16, 0, 0], hips: [0.010, -0.110, -0.060], pelvis: [26, 0, 0] }, feet: [sole_(0.09, 0.62, -0.02, 48), sole_(-0.12, HIGH, LEDGE + 0.10)] },
        { t: 1.06, up: 0.98, on: 0.44, curl: 0.16, hands: [[0.300, HIGH + 0.66, LEDGE + 0.22, 0], [0.280, HIGH + 0.62, LEDGE + 0.36, 0]], key: { chest: [30, 0, 0], head: [-6, 0, 0], hips: [-0.020, -0.200, 0.010], pelvis: [18, 0, 0] }, feet: [sole_(0.09, HIGH + 0.06, LEDGE + 0.02, 30), sole_(-0.11, HIGH, LEDGE + 0.13)] },
    ]), { ...calm, t: 1.26, chest: [8, 0, 0], hips: [0, -0.050, 0.010], pelvis: [4, 0, 0], left: back, right: mirror(back) }, { t: 1.45, ...calm }])));
    const LOW = 0.55;
    clips.push(await her.clip("Climb_Low", 0.95, 60, false, ALL, keyed([{ t: 0, ...calm }, ...climb([
        { t: 0.18, up: 0, on: 0.02, curl: 0.12, hands: [[0.220, 0.800, 0.260, 1], [0.300, 0.900, -0.060, 0]], key: { chest: [20, -6, 0], head: [-4, 0, 0], hips: [0, -0.110, 0.010], pelvis: [12, 0, 0] }, feet: STAND },
        { t: 0.36, up: 0.12, on: 0.14, curl: 0.06, hands: [[0.220, LOW + 0.02, LEDGE + 0.10, 1], [0.330, 1.000, -0.020, 0]], key: { chest: [36, -12, 0], head: [-12, 6, 0], hips: [0.010, -0.080, 0.020], pelvis: [20, -6, 0] }, feet: [sole_(0.085, 0.02, -0.050, 38), sole_(-0.10, LOW + 0.05, LEDGE + 0.06)] },
        { t: 0.54, up: 0.40, on: 0.34, curl: 0.10, hands: [[0.230, LOW + 0.05, LEDGE + 0.14, 1], [0.340, LOW + 0.72, 0.300, 0]], key: { chest: [34, -8, 0], head: [-10, 4, 0], hips: [-0.010, -0.130, 0.020], pelvis: [18, -3, 0] }, feet: [sole_(0.085, 0.34, 0.080, 48), sole_(-0.10, LOW, LEDGE + 0.13)] },
        { t: 0.70, up: 0.55, on: 0.48, curl: 0.18, hands: [[0.290, LOW + 0.86, 0.540, 0], [0.300, LOW + 0.88, 0.440, 0]], key: { chest: [14, 0, 0], head: [-2, 0, 0], hips: [-0.010, -0.060, 0.005], pelvis: [8, 0, 0] }, feet: [sole_(0.085, LOW + 0.05, 0.420, 18), sole_(-0.095, LOW, 0.500)] },
    ]), { t: 0.95, ...calm }])));

    // Her slow walk once more, with her hands on a crate, and with her arms out on a beam, one foot before the other.
    const slow = GAITS[0], walk = poses(slow).at;
    const palms = H([0.170, 0.690, 0.455], [0.05, 0.80, 0.45], [0, -0.1, 1], [0.85, -0.5, -0.2], 0.05);
    clips.push(await her.clip("Push_Loop", slow.cycle, Math.round(slow.cycle * 60) / slow.cycle, true, ALL, (t: number): Body => { const b = walk(t); return { ...b, hips: [b.hips[0], b.hips[1] - 0.095, b.hips[2] - 0.075], pelvis: [b.pelvis[0] + 20, b.pelvis[1] * 0.6, b.pelvis[2]], chest: [40, b.chest[1] * 0.4, 0], head: [-14, 0, 0], ...both(palms) }; }));
    clips.push(await her.clip("Balance_Loop", slow.cycle, Math.round(slow.cycle * 60) / slow.cycle, true, ALL, (t: number): Body => {
        const b = walk(t), k = t / slow.cycle, a = wave(k), wing_ = (s: number): Hand => H([0.560, 1.330 + 0.045 * a * s, 0.030], [1, 0.05 + 0.10 * a * s, 0.10], [0, -1, 0.1], [0, -0.3, -1], 0.10);
        return { ...b, waist: undefined, chest: [3, b.chest[1] * 0.4, 3.5 * a], head: [12, 0, -2.5 * a], pelvis: [b.pelvis[0], b.pelvis[1] * 0.7, b.pelvis[2]], left: wing_(1), right: mirror(wing_(-1)), feet: b.feet.map((f: Foot, i: number): Foot => ({ ...f, p: [(i ? -1 : 1) * 0.026, f.p[1], f.p[2]], out: 2 })) };
    }));

    // Two punches and a kick, for the bag; the kick is for the ball too.
    const guardL = H([0.110, 1.300, 0.250], [-0.35, 0.75, 0.40], [-0.8, 0.1, -0.5], [0.55, -0.85, 0.1], 0.95), guardR = mirror(H([0.120, 1.270, 0.190], [-0.35, 0.80, 0.35], [-0.8, 0.1, -0.5], [0.6, -0.8, 0], 0.95));
    const BOX: Foot[] = [onBall(0.090, 0.200, 0, 6), onBall(-0.110, -0.130, 14, 30)], box: Key = { t: 0, chest: [8, -16, 0], head: [-2, 6, 0], left: guardL, right: guardR, hips: [0, -0.070, 0.020], pelvis: [4, -12, 0], feet: BOX };
    const jab = H([0.040, 1.340, 0.560], [-0.05, 0.02, 1], [-0.2, -1, 0], [0.7, -0.7, 0], 0.98), cross = mirror(H([-0.010, 1.330, 0.580], [0.05, 0.02, 1], [-0.2, -1, 0], [0.7, -0.7, 0], 0.98));
    clips.push(await her.clip("Punch_Left", 0.75, 60, false, ALL, keyed([{ t: 0, ...calm }, { ...box, t: 0.12, chest: [8, -2, 0], feet: moving(STAND, BOX, [0.9, 0.7], [0.01, 0]) }, { ...box, t: 0.21, left: jab, chest: [10, -40, 0], pelvis: [5, -24, 0], hips: [0, -0.085, 0.070] }, { ...box, t: 0.27, left: jab, chest: [10, -41, 0], pelvis: [5, -24, 0], hips: [0, -0.085, 0.070] }, { ...box, t: 0.45 }, { t: 0.75, ...calm }]), true));
    clips.push(await her.clip("Punch_Right", 0.80, 60, false, ALL, keyed([{ t: 0, ...calm }, { ...box, t: 0.12, chest: [8, -30, 0], feet: moving(STAND, BOX, [0.9, 0.8], [0.01, 0]) }, { ...box, t: 0.24, right: cross, chest: [12, 34, 0], pelvis: [6, 22, 0], hips: [0, -0.090, 0.090], feet: [BOX[0], onBall(-0.100, -0.100, 38, 6)] }, { ...box, t: 0.31, right: cross, chest: [12, 35, 0], pelvis: [6, 22, 0], hips: [0, -0.090, 0.090], feet: [BOX[0], onBall(-0.100, -0.100, 38, 6)] }, { ...box, t: 0.50 }, { t: 0.80, ...calm }]), true));
    const PLANT = onBall(0.060, 0.060, 0, 14), armsKick = { left: H([0.360, 1.130, 0.200], [0.6, -0.2, 0.7], [-0.4, -0.9, 0], [0.5, -0.4, -0.7], 0.25), right: mirror(H([0.420, 1.080, -0.200], [0.7, -0.5, -0.5], [-0.4, -0.9, 0], [0.4, 0, -0.9], 0.25)) };
    const swingLeg = (thigh: number, knee: number, point: number): Foot => air(-1, -0.030, thigh, knee, point, -4);
    clips.push(await her.clip("Kick", 0.90, 60, false, ALL, keyed([{ t: 0, ...calm }, { t: 0.18, chest: [10, 14, 0], head: [6, 0, 0], ...armsKick, hips: [0.030, -0.030, 0.020], pelvis: [8, -10, 2], feet: [PLANT, swingLeg(-26, 72, 60)] }, { t: 0.32, chest: [2, -12, 0], head: [8, 0, 0], ...armsKick, hips: [0.036, -0.030, 0.050], pelvis: [-8, 10, 2], feet: [PLANT, swingLeg(42, 12, 44)] }, { t: 0.42, chest: [-2, -14, 0], head: [6, 0, 0], ...armsKick, hips: [0.036, -0.026, 0.040], pelvis: [-12, 12, 2], feet: [PLANT, swingLeg(62, 20, 36)] }, { t: 0.64, ...calm, feet: [PLANT, swingLeg(18, 40, 20)], hips: [0.030, -0.020, 0.010] }, { t: 0.90, ...calm }]), true));

    // Greetings and moods.
    const waved = (x: number): Hand => mirror(H([0.330 + 0.070 * x, 1.560, 0.120], [0.18 + 0.42 * x, 1, 0], [0, 0, 1], [0.55, -0.85, -0.1], 0.04)), hi = (t: number, x: number): Key => ({ ...calm, t, chest: [-2, 4, 3], head: [-1, -3, 6 + 2 * x], right: waved(x) });
    clips.push(await her.clip("Wave", 2.20, 60, false, ALL, keyed([{ t: 0, ...calm }, hi(0.42, 0), hi(0.62, 1), hi(0.84, -0.6), hi(1.06, 1), hi(1.28, -0.6), hi(1.48, 0.9), hi(1.64, 0.2), { t: 2.05, ...calm }, { t: 2.20, ...calm }]), true));
    const folded = H([0.050, 0.900, 0.165], [-0.55, -0.80, 0.10], [-0.15, -0.1, -1], [0.95, -0.1, -0.35], 0.04), TOGETHER: Foot[] = [{ p: [0.056, ANKLE, -0.012], heel: 0, out: 5, toes: 0 }, { p: [-0.056, ANKLE, -0.008], heel: 0, out: 5, toes: 0 }];
    const bowed: Key = { t: 0, chest: [30, 0, 0], head: [10, 0, 0], ...both({ ...folded, p: [0.050, 0.740, 0.330] }), hips: [0, -0.008, -0.060], pelvis: [22, 0, 0], feet: TOGETHER };
    clips.push(await her.clip("Bow", 2.30, 60, false, ALL, keyed([{ t: 0, ...calm }, { ...calm, t: 0.45, chest: [0, 0, 0], head: [0, 0, 0], ...both(folded), hips: [0, 0, 0], pelvis: [0, 0, 0], feet: TOGETHER }, { ...bowed, t: 0.95 }, { ...bowed, t: 1.30 }, { ...calm, t: 1.80, chest: [0, 0, 0], head: [-2, 0, 0], ...both(folded), hips: [0, 0, 0], pelvis: [0, 0, 0], feet: TOGETHER }, { t: 2.20, ...calm }, { t: 2.30, ...calm }]), true));
    const fist = H([0.330, 1.700, 0.080], [-0.1, 1, 0.1], [-0.3, 0.1, 1], [0.8, -0.5, 0.2], 0.95), dip = H([0.250, 1.130, 0.170], [-0.2, 0.8, 0.5], [-0.7, 0.1, -0.6], [0.6, -0.8, -0.1], 0.95), leap = (y: number, a: number, b: number): Foot[] => [air(1, y, a, b, 30, 20), air(-1, y, a - 14, b + 24, 34, 24)];
    const dipped: Key = { t: 0, chest: [14, 0, 0], head: [2, 0, 0], ...both(dip), hips: [0, -0.110, -0.010], pelvis: [8, 0, 0], feet: STAND };
    clips.push(await her.clip("Cheer", 1.70, 60, false, ALL, keyed([{ t: 0, ...calm }, { ...dipped, t: 0.26 }, { t: 0.40, chest: [-6, 0, 0], head: [-8, 0, 0], ...both(fist), hips: [0, 0.050, 0], pelvis: [-3, 0, 0], feet: tiptoe(46, 0, 0) }, { t: 0.56, chest: [-9, 0, 3], head: [-10, 0, 4], ...both(fist), hips: [0, 0.200, 0], pelvis: [-5, 0, 0], feet: leap(0.200, 24, 74) }, { t: 0.72, chest: [-4, 0, 0], head: [-6, 0, 0], ...both(fist), hips: [0, 0.040, 0], pelvis: [-2, 0, 0], feet: tiptoe(40, 0, 0) }, { ...dipped, t: 0.86, chest: [10, 0, 0], ...both(fist), hips: [0, -0.090, 0] }, { ...calm, t: 1.12, ...both({ ...fist, p: [0.320, 1.640, 0.100] }), chest: [-3, 0, 0], head: [-4, 0, 5] }, { t: 1.60, ...calm }, { t: 1.70, ...calm }]), true));
    // A fox's dance: hips from side to side, paws before her, two bars to the loop.
    clips.push(await her.clip("Dance_Loop", 3.2, 60, true, ALL, (t: number): Body => {
        const k = t / 3.2, side = wave(k * 2), beat = Math.abs(Math.sin(k * Math.PI * 8)), turn = wave(k), over_ = wave(k * 2 + 0.07);
        const paw = (s: number): Hand => { const l = 0.5 + 0.5 * s * over_; return H([0.165 + 0.10 * (1 - l), mix(1.180, 1.470, l), mix(0.250, 0.200, l)], [-0.12, 0.92, 0.45 - 0.5 * l], [0.05, -0.35, 1], [0.8, -0.65, -0.1], 0.42); };
        const lift = (s: number): Foot => { const l = Math.max(0, -s * side), f = onBall(s * 0.110, s > 0 ? 0.010 : 0.020, 34 * l, 10); return f; };
        return { hips: [0.052 * side, -0.052 - 0.030 * beat, 0.004], pelvis: [2, 9 * side + 5 * turn, 6.0 * side], chest: [4, -6 * side + 4 * turn, -5.5 * side], head: [2, 5 * turn, 8 * over_], left: paw(1), right: mirror(paw(-1)), feet: [lift(1), lift(-1)] };
    }));
    // A hand goes out to a door.
    const door = mirror(H([0.140, 1.080, 0.480], [0.05, 0.1, 1], [-1, -0.2, 0], [0.8, -0.6, -0.2], 0.30));
    clips.push(await her.clip("Reach", 1.00, 60, false, ALL, keyed([{ t: 0, ...calm }, { ...calm, t: 0.32, chest: [6, 14, 0], head: [6, -4, 0], right: door, hips: [0, -0.010, 0.030] }, { ...calm, t: 0.50, chest: [9, 20, 0], head: [4, -4, 0], right: { ...door, p: [-0.140, 1.080, 0.545] }, hips: [0, -0.014, 0.045] }, { t: 0.90, ...calm }, { t: 1.00, ...calm }]), true));
    // What was filmed takes the place of what was thought up.
    return [...clips.filter((c: AnimationClip) => !(c.name in REAL)), ...await realClips(her)];
}
