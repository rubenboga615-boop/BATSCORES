import { AnimationClip, Bone, Euler, KeyframeTrack, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from "three";
import { task } from "clay";
import { HandPose, fistPose, openPose } from "./fingers";
import { ARMS_DOWN, FOREARM, Rig, SHIN, THIGH, UPPER_ARM } from "./rig";

/**
 * Turns poses into clips. Every pose is a `Body`: where the hips, chest, head, feet and hands are, in her own space (metres, Y up, she faces +Z,
 * her left is +X). `Figure` bends the skeleton to it. Turns are in degrees: lean forward, turn to her left, lift her left side.
 */
/**
 * A wrist's place, the ways its fingers and its palm point, which way the elbow hangs, how curled the fingers are, and how far they hold the pistol (0 to 1).
 * With `hung` the place is measured from her shoulder, and `lift` raises that shoulder by so many degrees.
 */
export type Hand = { p: number[]; fingers: number[]; palm: number[]; elbow: number[]; curl: number; gun?: number; hung?: boolean; lift?: number };
/** Ankle place, and turns: heel up, toes outward, toes up from the ground. */
export type Foot = { p: number[]; heel: number; out: number; toes: number };
/** `waist` turns the two joints between hips and chest; without it they share the turn between them. */
export type Body = { hips: number[]; pelvis: number[]; chest: number[]; head: number[]; left: Hand; right: Hand; feet: Foot[]; waist?: number[][] };

/** Her hip joints above the ground and ahead of her middle, and from the middle to either side. */
export const HIP = 0.905, HIP_AHEAD = 0.024, HIP_SIDE = 0.085;
/** Her ankle and ball joints above the ground when she stands. */
export const ANKLE = 0.122, BALL = 0.028;
/** From the ball joint back to the ankle, and back to the end of the heel. */
export const TO_ANKLE = 0.110;
const TO_HEEL = 0.150;
/** Under her toes: how far ahead of the ball joint, and how high above the ground when she stands. The boot turns up toward its tip, and there she rolls over it. */
export const TREAD = [[0, 0], [0.024, 0.0006], [0.042, 0.0042], [0.0655, 0.0130]];

/** One moment of a recording (motion/prendre.py): hips over the ground, turns of the trunk from standing straight, which way each limb goes. */
export type Real = { real: Record<string, number[]>; curl: number };

export const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** Clips that keep their last pose for this many seconds more: the Animator starts a clip over when it ends, even while the game still fades it out. */
const HELD = 0.6;
const FINGERS = ["index", "middle", "ring", "pinky", "thumb"];
export const TORSO = ["spine_01", "spine_02", "spine_03", "neck_01", "Head"];
const LEGS = ["pelvis", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"];
function armBones(side: string): string[] {
    const out = ["clavicle_" + side, "upperarm_" + side, "lowerarm_" + side, "hand_" + side];
    for (const f of FINGERS) { for (let k = 1; k <= 3; k++) { out.push(`${f}_0${k}_${side}`); } }
    return out;
}
export const ALL = [...LEGS, ...TORSO, ...armBones("l"), ...armBones("r")];
export const UPPER = [...TORSO, ...armBones("l"), ...armBones("r")];

/* ---------- small maths ---------- */

export function clamp(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }
export function mix(a: number, b: number, t: number): number { return a + (b - a) * t; }
export function ease(t: number): number { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); }
export function vec(p: number[]): Vector3 { return new Vector3(p[0], p[1], p[2]); }
export function wave(turns: number): number { return Math.sin(turns * Math.PI * 2); }
export function turned(a: number[]): Quaternion { return new Quaternion().setFromEuler(new Euler(a[0] * DEG, a[1] * DEG, a[2] * DEG, "YXZ")); }
/** Axes along `a`, with `b` as near as it can be to square with it. */
function frame(a: Vector3, b: Vector3): Quaternion {
    const y = a.clone().normalize(), x = b.clone().addScaledVector(y, -b.dot(y)).normalize(), z = new Vector3().crossVectors(x, y);
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}
/** The turn that carries one pair of directions onto another. */
function carry(a: Vector3, b: Vector3, toA: Vector3, toB: Vector3): Quaternion { return frame(toA, toB).multiply(frame(a, b).invert()); }

/** A curve through numbers at uneven times. It never overshoots a key, and rests where two keys agree. */
export function through(times: number[], rows: number[][], t: number): number[] {
    const n = times.length;
    let i = 0;
    while (i < n - 2 && t > times[i + 1]) { i += 1; }
    const h = times[i + 1] - times[i], u = clamp((t - times[i]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    const slope = (k: number, c: number): number => {
        if (k <= 0 || k >= n - 1) { return 0; }
        const ha = times[k] - times[k - 1], hb = times[k + 1] - times[k], a = (rows[k][c] - rows[k - 1][c]) / ha, b = (rows[k + 1][c] - rows[k][c]) / hb;
        return a * b <= 0 ? 0 : 3 * (ha + hb) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
    };
    return rows[i].map((v: number, c: number) => v * (2 * u3 - 3 * u2 + 1) + slope(i, c) * h * (u3 - 2 * u2 + u) + rows[i + 1][c] * (3 * u2 - 2 * u3) + slope(i + 1, c) * h * (u3 - u2));
}

/* ---------- the skeleton ---------- */

class Joint {
    readonly name: string;
    readonly parent: Joint | null;
    /** Rest turn and place, with the arms straight out. */
    readonly rest: Quaternion;
    readonly at: Vector3;
    /** How far this pose has turned it from rest, in world axes, and where that puts it. */
    readonly turn = new Quaternion();
    readonly place = new Vector3();
    constructor(name: string, parent: Joint | null, rest: Quaternion, at: Vector3) {
        this.name = name; this.parent = parent; this.rest = rest; this.at = at;
        this.place.copy(at);
    }
    /** Follow the parent. */
    follow(): void {
        const p = this.parent;
        if (p !== null) { this.place.copy(this.at).sub(p.at).applyQuaternion(p.turn).add(p.place); }
    }
}

export class Figure {
    private readonly joints = new Map<string, Joint>();
    /** The most any arm or leg fell short of its target in the clip being made, for checking poses. */
    short = 0;

    constructor(rig: Rig) {
        const visit = (bone: Bone, parent: Joint | null, above: Quaternion, at: Vector3): void => {
            const laid = rig.flat.get(bone.name), rest = above.clone();
            if (laid === undefined) { rest.multiply(bone.quaternion); } else { rest.multiply(laid); }
            if (bone.name === "upperarm_l") { rest.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), ARMS_DOWN * DEG)); }
            if (bone.name === "upperarm_r") { rest.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -ARMS_DOWN * DEG)); }
            const joint = new Joint(bone.name, parent, rest, at);
            this.joints.set(bone.name, joint);
            for (const child of bone.children) { if (child instanceof Bone) { visit(child, joint, rest, child.position.clone().applyQuaternion(rest).add(at)); } }
        };
        const root = rig.root, above = root.parent;
        root.updateMatrixWorld(true);
        visit(root, null, above === undefined || above === null ? new Quaternion() : above.getWorldQuaternion(new Quaternion()), root.getWorldPosition(new Vector3()));
    }

    joint(name: string): Joint {
        const j = this.joints.get(name);
        if (j === undefined) { throw new Error("no bone " + name); }
        return j;
    }

    /** A recorded moment on her own bones: directions and turns are the person's, lengths are hers, and her soles meet her own ground. */
    private record(m: Real): void {
        const f = m.real, q = (k: string): Quaternion => new Quaternion(f[k][0], f[k][1], f[k][2], f[k][3]).normalize(), pelvis = this.joint("pelvis"), hipL = this.joint("thigh_l"), hipR = this.joint("thigh_r");
        pelvis.turn.copy(q("pelvis"));
        const centre = hipL.at.clone().add(hipR.at).multiplyScalar(0.5);
        pelvis.place.set(f.hip[0], ANKLE + f.hip[1], f.hip[2] + centre.z).sub(centre.sub(pelvis.at).applyQuaternion(pelvis.turn));
        const trunk = ["low", "mid", "chest", "neck", "head"];
        for (let i = 0; i < 5; i++) { const j = this.joint(TORSO[i]); j.follow(); j.turn.copy(q(trunk[i])); }
        for (const [side, s] of [["l", 1], ["r", -1]] as [string, number][]) {
            const thigh = this.joint("thigh_" + side), calf = this.joint("calf_" + side), ankle = this.joint("foot_" + side), ball = this.joint("ball_" + side), foot = q("foot_" + side);
            thigh.follow();
            const goal = thigh.place.clone().add(vec(f["ankle_" + side])), way = vec(f["ankle_" + side]).normalize(), knee = vec(f["knee_" + side]);
            const pole = knee.addScaledVector(way, -knee.dot(way)).add(new Vector3(0, 0, 0.03).applyQuaternion(q("thigh_" + side)));
            const ahead = new Vector3(0, 0, 1).applyQuaternion(foot), level = new Quaternion().setFromAxisAngle(Y, Math.atan2(ahead.x, ahead.z)), upright = new Vector3(0, 1, 0).applyQuaternion(foot).y;
            // On the ground the boot lies flat unless she really stands on its toes or heel.
            const near = 1 - ease((goal.y - ANKLE - 0.02) / 0.05), lie = near * (1 - ease((Math.acos(clamp(upright, -1, 1)) / DEG - 6) / 12));
            foot.slerp(level, lie);
            for (let k = 0; k < 2; k++) {
                this.reach(thigh, calf, ankle, goal, pole, X, THIGH, SHIN);
                ankle.turn.copy(foot); ball.follow();
                const toe = ball.place.y - BALL, heel = ankle.place.y + new Vector3(0, -ANKLE, -0.045).applyQuaternion(foot).y, low = Math.min(toe, heel);
                goal.y -= low < 0 ? low : low * (1 - ease((low - 0.008) / 0.030));
                ball.turn.copy(foot).slerp(level, ahead.y < 0 ? 1 - ease((toe - 0.01) / 0.05) : 0);
            }
        }
        for (const [side, s] of [["l", 1], ["r", -1]] as [string, number][]) {
            // Her sleeves and skirt are wider than the clothes of whoever was filmed: hanging arms keep a little further off.
            const off = (v: Vector3, by: number): Vector3 => { v.addScaledVector(new Vector3(s, 0, 0).applyQuaternion(pelvis.turn), by * Math.max(0, -v.y)); return v.normalize(); };
            const up = off(vec(f["upper_" + side]), 0.10), fore = off(vec(f["fore_" + side]), 0.06), p = up.clone().multiplyScalar(UPPER_ARM).addScaledVector(fore, FOREARM);
            const upper = this.shoulder(side, s, { p: p.toArray(), hung: true, fingers: [], palm: [], elbow: [], curl: 0 }), lower = this.joint("lowerarm_" + side), wrist = this.joint("hand_" + side), way = p.clone().normalize();
            const pole = up.clone().multiplyScalar(UPPER_ARM); pole.addScaledVector(way, -pole.dot(way)).add(new Vector3(0, 0, -0.02).applyQuaternion(q("arm_" + side)));
            const along = this.reach(upper, lower, wrist, p.add(upper.place), pole, new Vector3(0, -s, 0), UPPER_ARM, FOREARM);
            wrist.turn.copy(lower.turn).slerp(q("hand_" + side), 0.6);
            this.twist(lower, wrist, along);
            this.fingers(side, openPose(s, m.curl));
        }
    }

    pose(body: Body | Real): void {
        if ("real" in body) { this.record(body); return; }
        const pelvis = this.joint("pelvis"), chest = turned(body.chest), head = turned(body.head);
        pelvis.turn.copy(turned(body.pelvis));
        pelvis.place.copy(pelvis.at).add(vec(body.hips));
        const share = [0.36, 0.70, 1], waist = body.waist;
        for (let i = 0; i < 3; i++) {
            const j = this.joint(TORSO[i]);
            j.follow();
            if (waist !== undefined && i < 2) { j.turn.copy(turned(waist[i])); } else { j.turn.copy(pelvis.turn).slerp(chest, share[i]); }
        }
        const neck = this.joint("neck_01"), skull = this.joint("Head");
        neck.follow(); neck.turn.copy(chest).slerp(head, 0.5);
        skull.follow(); skull.turn.copy(head);
        this.leg("l", 1, body.feet[0]);
        this.leg("r", -1, body.feet[1]);
        this.arm("l", 1, body.left);
        this.arm("r", -1, body.right);
    }

    /** Bends a two-bone limb so that its end reaches `goal`, with the middle joint toward `pole`. `hinge` is the rest axis it folds about. */
    private reach(upper: Joint, lower: Joint, end: Joint, goal: Vector3, pole: Vector3, hinge: Vector3, a: number, b: number): Vector3 {
        const to = goal.clone().sub(upper.place), long = to.length(), span = clamp(long, 0.06, (a + b) * 0.9985);
        this.short = Math.max(this.short, long - span);
        const along = to.divideScalar(long), out = pole.clone().addScaledVector(along, -pole.dot(along)).normalize();
        const cos = clamp((a * a + span * span - b * b) / (2 * a * span), -1, 1);
        const middle = upper.place.clone().addScaledVector(along, cos * a).addScaledVector(out, Math.sqrt(1 - cos * cos) * a);
        const tip = upper.place.clone().addScaledVector(along, span), axis = new Vector3().crossVectors(out, along);
        const low = tip.clone().sub(middle).normalize();
        upper.turn.copy(carry(lower.at.clone().sub(upper.at), hinge, middle.clone().sub(upper.place), axis));
        lower.turn.copy(carry(end.at.clone().sub(lower.at), hinge, low, axis));
        lower.follow();
        end.follow();
        return low;
    }

    private leg(side: string, s: number, foot: Foot): void {
        const thigh = this.joint("thigh_" + side), calf = this.joint("calf_" + side), ankle = this.joint("foot_" + side), ball = this.joint("ball_" + side);
        thigh.follow();
        const out = new Quaternion().setFromAxisAngle(Y, foot.out * s * DEG);
        this.reach(thigh, calf, ankle, vec(foot.p), new Vector3(0, 0, 1).applyQuaternion(new Quaternion().setFromAxisAngle(Y, foot.out * 0.7 * s * DEG)), X, THIGH, SHIN);
        ankle.turn.copy(out).multiply(new Quaternion().setFromAxisAngle(X, foot.heel * DEG));
        ball.follow();
        ball.turn.copy(out).multiply(new Quaternion().setFromAxisAngle(X, foot.toes * DEG));
    }

    /** The collarbone lifts and swings a little toward the hand before the arm bends. */
    private shoulder(side: string, s: number, hand: Hand): Joint {
        const bone = this.joint("clavicle_" + side), upper = this.joint("upperarm_" + side), chest = this.joint("spine_03");
        bone.follow(); bone.turn.copy(chest.turn);
        upper.follow();
        const to = vec(hand.p).sub(hand.hung === true ? new Vector3() : upper.place).applyQuaternion(chest.turn.clone().invert());
        const lift = clamp(to.y * 0.55 + 0.10, -0.13, 0.36) + (hand.lift ?? 0) * DEG, swing = clamp((to.z - 0.12) * 0.9, -0.12, 0.38);
        const nudge = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), lift * s).multiply(new Quaternion().setFromAxisAngle(Y, -swing * s));
        bone.turn.multiply(nudge);
        upper.follow();
        return upper;
    }

    /** Half of the wrist's twist goes into the forearm, as it does in a real arm. */
    private twist(lower: Joint, hand: Joint, along: Vector3): void {
        const r = hand.turn.clone().multiply(lower.turn.clone().invert());
        let angle = 2 * Math.atan2(r.x * along.x + r.y * along.y + r.z * along.z, r.w);
        if (angle > Math.PI) { angle -= Math.PI * 2; }
        if (angle < -Math.PI) { angle += Math.PI * 2; }
        lower.turn.premultiply(new Quaternion().setFromAxisAngle(along, angle * 0.5));
    }

    private arm(side: string, s: number, hand: Hand): void {
        const goal = vec(hand.p), lower = this.joint("lowerarm_" + side), wrist = this.joint("hand_" + side), upper = this.shoulder(side, s, hand);
        if (hand.hung === true) { goal.add(upper.place); }
        const along = this.reach(upper, lower, wrist, goal, vec(hand.elbow), new Vector3(0, -s, 0), UPPER_ARM, FOREARM);
        wrist.turn.copy(carry(new Vector3(s, 0, 0), new Vector3(0, -1, 0), vec(hand.fingers).normalize(), vec(hand.palm).normalize()));
        this.twist(lower, wrist, along);
        const pose = openPose(s, hand.curl), gun = hand.gun ?? 0;
        if (gun > 0) {
            // Three fingers and the thumb close round the grip. The first finger lies along the guard.
            const fist = fistPose(s), long = openPose(s, 0.12);
            for (let f = 0; f < 5; f++) { for (let k = 0; k < 3; k++) { pose[f][k].slerp(f === 0 ? long[f][k] : fist[f][k], gun); } }
        }
        this.fingers(side, pose);
    }

    private fingers(side: string, pose: HandPose): void {
        const palm = this.joint("hand_" + side).turn;
        for (let f = 0; f < 5; f++) { for (let k = 0; k < 3; k++) { this.joint(`${FINGERS[f]}_0${k + 1}_${side}`).turn.copy(palm).multiply(pose[f][k]); } }
    }

    /**
     * A clip of `names`, posed `fps` times a second. A loop ends exactly as it starts.
     */
    async clip(name: string, duration: number, fps: number, loop: boolean, names: string[], at: (t: number) => Body | Real, hold = false): Promise<AnimationClip> {
        const frames = Math.round(duration * fps), times: number[] = [], values: number[][] = names.map((): number[] => []), hips: number[] = [];
        const pelvis = this.joint("pelvis"), root = this.joint("root"), back = root.rest.clone().invert(), local = new Quaternion(), p = new Vector3();
        this.short = 0;
        for (let f = 0; f <= frames; f++) {
            times.push(duration * f / frames);
            this.pose(at(loop && f === frames ? 0 : duration * f / frames));
            for (let i = 0; i < names.length; i++) {
                const j = this.joint(names[i]), q = values[i], above = j.parent!;
                local.copy(above.turn).multiply(above.rest).invert().multiply(j.turn).multiply(j.rest).normalize();
                const k = q.length - 4, flip = k >= 0 && q[k] * local.x + q[k + 1] * local.y + q[k + 2] * local.z + q[k + 3] * local.w < 0 ? -1 : 1;
                q.push(local.x * flip, local.y * flip, local.z * flip, local.w * flip);
            }
            p.copy(pelvis.place).sub(root.at).applyQuaternion(back);
            hips.push(p.x, p.y, p.z);
            if (f % 12 === 11) { await task.wait(); }
        }
        const held = hold ? HELD : 0;
        if (held > 0) { times.push(duration + held); hips.push(...hips.slice(-3)); for (const q of values) { q.push(...q.slice(-4)); } }
        const tracks: KeyframeTrack[] = names.map((n: string, i: number): KeyframeTrack => new QuaternionKeyframeTrack(`${n}.quaternion`, times, values[i]));
        if (names.includes("pelvis")) { tracks.push(new VectorKeyframeTrack("pelvis.position", times, hips)); }
        if (this.short > 0.004) { console.log(name, "falls short by", Math.round(this.short * 1000), "mm"); }
        return new AnimationClip(name, duration + held, tracks);
    }
}

/* ---------- feet ---------- */

/** Height of a foot's lowest point above its ball joint, for a foot and toes at these angles. It is below, so the number is negative. */
export function sole(heel: number, toes: number): number {
    return Math.min(-BALL * Math.cos(heel * DEG) + TO_HEEL * Math.sin(heel * DEG), tread(toes)[0]);
}

/** The lowest point under toes tilted by `toes` degrees: its height above the ball joint, how far that joint has come forward since they lay flat if she rolled over them without sliding. */
export function tread(toes: number): number[] {
    const c = Math.cos(toes * DEG), s = Math.sin(toes * DEG);
    let low = 9, ahead = 0, way = 0;
    for (const [i, [z, y]] of TREAD.entries()) {
        if (i > 0) { way += Math.hypot(z - TREAD[i - 1][0], y - TREAD[i - 1][1]); }
        const under = (y - BALL) * c - z * s;
        if (under < low) { low = under; ahead = way - (y - BALL) * s - z * c; }
    }
    return [low, ahead];
}

/** The ankle behind a ball joint, for a foot pitched by `heel` degrees: height, then distance ahead. */
export function ankleOf(y: number, z: number, heel: number): number[] {
    const h = heel * DEG;
    return [y + (ANKLE - BALL) * Math.cos(h) + TO_ANKLE * Math.sin(h), z + (ANKLE - BALL) * Math.sin(h) - TO_ANKLE * Math.cos(h)];
}
