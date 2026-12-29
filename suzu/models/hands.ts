import { Color, Quaternion, Vector3 } from "three";
import { task } from "clay";
import { CLOTH, tone } from "../src/player/toon";
import { EASE, FINGERS, GIRTH, HandPose, jointsOf, openPose, restPose } from "./fingers";
import { Field, ball, carve, melt, slope } from "./form";
import { Load, attach, quick } from "./kit";
import { ARMS_DOWN, Rig } from "./rig";
import { Sculpt, Stamp, smoothstep } from "./sculpt";
import { cut, hem, sheets } from "./seams";

/**
 * Her gloved hands. A glove is one skin, carved round the bones of `fingers.ts` with the fingers fanned, so that they come apart cleanly, and hung on them.
 * It is worked out for the left hand in the axes of `fingers.ts` and mirrored for the right.
 */

export const GLOVE = new Color(0x3d2c3b);
/** Sheets of the drawing in `src/player/paint/torso.ts`: the back of the glove and the palm. */
const BACK = 4, INSIDE = 5;

/** Wrist and palm: distance from the wrist, half width, half thickness, how far the middle lies toward the first finger, and up. */
const PALM = [
    [-0.066, 0.0226, 0.0216, 0, 0], [-0.045, 0.0214, 0.0194, 0, 0], [-0.025, 0.0204, 0.0170, 0, 0], [-0.008, 0.0200, 0.0154, 0, 0], [0.006, 0.0208, 0.0146, 0.0004, -0.0003],
    [0.022, 0.0236, 0.0138, 0.0008, -0.0006], [0.040, 0.0262, 0.0124, 0.0006, -0.0004], [0.054, 0.0272, 0.0104, 0.0004, 0], [0.065, 0.0262, 0.0080, 0.0005, 0], [0.073, 0.0236, 0.0052, 0.0008, 0], [0.077, 0.0200, 0.0027, 0.0010, 0],
];
/** Where the glove ends on her forearm. */
export const CUFF = 0.060;

/** Distance to a line between two points. Leaves how far along it that is, and the metres from its start (below 0 behind it). */
let along = 0, past = 0;
function bone(x: number, y: number, z: number, a: Vector3, b: Vector3): number {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz, u = ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / l, t = Math.max(0, Math.min(1, u));
    along = t; past = u * Math.sqrt(l);
    return Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t);
}

type Glove = { skin: Stamp; edge: Stamp; loads: (x: number, y: number, z: number) => number[][] };

/** The left glove, laid flat, and how much each bone carries of a point: [finger * 3 + joint, share], 15 for the palm and 16 for the forearm. */
async function shape(): Promise<Glove> {
    const joints = jointsOf(openPose(1, EASE)), wide = quick(PALM, 1), deep = quick(PALM, 2), cz = quick(PALM, 3), cy = quick(PALM, 4), first = PALM[0][0], last = PALM[PALM.length - 1][0];
    // The last bone ends as far short of the fingertip as the tip is thick.
    const ends = joints.map((row: Vector3[], f: number) => row[3].clone().addScaledVector(row[3].clone().sub(row[2]).normalize(), -GIRTH[f][3]));
    const slab: Field = (x, y, z) => {
        const xx = Math.max(first, Math.min(last, x)), hw = wide(xx), ht = deep(xx), a = Math.abs(z - cz(xx)) / hw, b = Math.abs(y - cy(xx)) / ht;
        const l = Math.pow(Math.pow(a, 2.3) + Math.pow(b, 2.3), 1 / 2.3), g = Math.sqrt(a * a / (hw * hw) + b * b / (ht * ht));
        let out = g < 1e-6 ? -ht : Math.hypot(a, b) * (l - 1) / g;
        if (x !== xx) { const o = Math.max(0, out); out = Math.sqrt(o * o + (x - xx) * (x - xx)) + Math.min(0, out); }
        return out;
    };
    const part = (f: number, k: number, x: number, y: number, z: number): number => {
        const d = bone(x, y, z, joints[f][k], k === 2 ? ends[f] : joints[f][k + 1]);
        // The last bone keeps its width at first and then runs to a soft point.
        return d - (GIRTH[f][k] + (GIRTH[f][k + 1] - GIRTH[f][k]) * (k === 2 ? along * along : along));
    };
    const finger = (f: number, x: number, y: number, z: number): number => melt(melt(part(f, 0, x, y, z), part(f, 1, x, y, z), 0.0010), part(f, 2, x, y, z), 0.0010);
    const glove: Field = (x, y, z) => {
        let palm = slab(x, y, z);
        // The heel of the hand under the little finger, and the four knuckles.
        palm = melt(palm, ball(x, y, z, 0.027, -0.0080, -0.0130, 0.030, 0.0100, 0.0115), 0.010);
        for (let f = 0; f < 4; f++) { const j = joints[f][0]; palm = melt(palm, Math.hypot(x - j.x + 0.001, y - j.y - 0.0030, z - j.z) - GIRTH[f][0] + 0.0004, 0.006); }
        palm = melt(palm, finger(4, x, y, z), 0.013);
        let out = palm;
        for (let f = 0; f < 4; f++) { out = Math.min(out, melt(finger(f, x, y, z), palm, 0.006)); }
        return out;
    };
    const lo = new Vector3(first, 9, 9), hi = new Vector3(-9, -9, -9);
    for (const row of joints) { for (const p of row) { lo.min(p); hi.max(p); } }
    lo.set(first, Math.min(lo.y - 0.010, -0.028), Math.min(lo.z - 0.010, -0.030)); hi.addScalar(0.010); hi.y = Math.max(hi.y, 0.025);
    // Wrist and palm bend little: the mesh is drawn out along them, and finer from the knuckles on.
    const KNUCKLES = 0.060, draw = (x: number): number => KNUCKLES + (x - KNUCKLES) * (x < KNUCKLES ? 1.6 : 1.1), press = (x: number): number => KNUCKLES + (x - KNUCKLES) / (x < KNUCKLES ? 1.6 : 1.1);
    const whole = await carve((x, y, z) => glove(draw(x), y, z), new Vector3(press(lo.x), lo.y, lo.z), new Vector3(press(hi.x), hi.y, hi.z), 0.0027), n = new Vector3();
    for (let i = 0; i < whole.position.length; i += 3) {
        whole.position[i] = draw(whole.position[i]);
        slope(glove, whole.position[i], whole.position[i + 1], whole.position[i + 2], n).toArray(whole.normal, i);
    }
    const open = cut(whole, (x) => x + CUFF), at = joints.map((row: Vector3[]) => [0, row[0].distanceTo(row[1]), row[0].distanceTo(row[1]) + row[1].distanceTo(row[2])]);

    const loads = (x: number, y: number, z: number): number[][] => {
        const gap: number[] = [], where: number[] = [];
        for (let f = 0; f < 5; f++) {
            let best = 9, s = 0;
            for (let k = 0; k < 3; k++) {
                const d = part(f, k, x, y, z);
                // Behind the first joint counts too: that is where the finger takes over from the palm.
                if (d < best) { best = d; s = at[f][k] + (k === 0 ? Math.min(past, at[f][1]) : Math.max(0, past)); }
            }
            gap.push(best); where.push(s);
        }
        const near = Math.min(...gap), out: number[][] = [];
        let left = 1;
        const shares = gap.map((d: number) => smoothstep(0.0024, 0, d - near)), all = shares.reduce((a: number, b: number) => a + b, 0);
        for (let f = 0; f < 5; f++) {
            const s = where[f], own = shares[f] / all * (f === 4 ? smoothstep(0.004, 0.026, s) * smoothstep(0.011, 0.002, gap[4]) : smoothstep(-0.008, 0.009, s) * smoothstep(0.010, 0.004, gap[f]));
            if (own < 0.001) { continue; }
            const second = smoothstep(at[f][1] - 0.0052, at[f][1] + 0.0052, s), third = smoothstep(at[f][2] - 0.0046, at[f][2] + 0.0046, s);
            out.push([f * 3, own * (1 - second)], [f * 3 + 1, own * (second - third)], [f * 3 + 2, own * third]);
            left -= own;
        }
        const hand = smoothstep(-0.014, 0.014, x);
        out.push([15, left * hand], [16, left * (1 - hand)]);
        return out;
    };
    return { skin: sheets(open.left, (n, at) => n.y > 0.4 && at.x < 0.064 ? BACK : INSIDE, (x, _y, z) => [z, x]), edge: hem(open.edges[0], 0.0017, 0.005), loads };
}

/** Turns a hand's bones, still as they were bound, to another pose. */
function settle(rig: Rig, side: number, pose: HandPose): void {
    const s = side === 0 ? 1 : -1, turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -s * ARMS_DOWN * Math.PI / 180), world: Quaternion[] = [];
    const each = (go: (name: string, f: number, k: number) => void): void => { for (let f = 0; f < 5; f++) { for (let k = 0; k < 3; k++) { go(`${FINGERS[f]}_0${k + 1}${side === 0 ? "_l" : "_r"}`, f, k); } } };
    each((name, f, k) => { world.push(turn.clone().multiply(pose[f][k]).multiply(turn.clone().multiply(rig.grips[side][f][k]).invert()).multiply(rig.bones.get(name)!.getWorldQuaternion(new Quaternion()))); });
    each((name, f, k) => { const b = rig.bones.get(name)!; b.quaternion.copy(b.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(world[f * 3 + k])); b.updateMatrixWorld(true); });
}

export async function buildHands(rig: Rig, to: Sculpt): Promise<void> {
    const glove = await shape(), p = new Vector3();
    await task.wait();
    for (const side of [0, 1]) {
        const s = side === 0 ? 1 : -1, tag = side === 0 ? "_l" : "_r", bones: number[] = [];
        for (const f of FINGERS) { for (let k = 1; k < 4; k++) { bones.push(rig.id.get(`${f}_0${k}${tag}`)!); } }
        bones.push(rig.id.get("hand" + tag)!, rig.id.get("lowerarm" + tag)!);
        const wrist = rig.bones.get("hand" + tag)!.getWorldPosition(new Vector3()), down = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -s * ARMS_DOWN * Math.PI / 180), back = down.clone().invert();
        for (const part of [glove.skin, glove.edge]) {
            const own: Stamp = { position: part.position.slice(), normal: part.normal.slice(), uv: part.uv.slice(), index: part.index.slice() };
            for (let i = 0; i < own.position.length; i += 3) {
                p.fromArray(own.position, i); p.x *= s; p.applyQuaternion(down).add(wrist).toArray(own.position, i);
                p.fromArray(own.normal, i); p.x *= s; p.applyQuaternion(down).toArray(own.normal, i);
            }
            if (s < 0) { for (let i = 0; i < own.index.length; i += 3) { const k = own.index[i + 1]; own.index[i + 1] = own.index[i + 2]; own.index[i + 2] = k; } }
            attach(to, own, GLOVE, (x, y, z, _u, _v, load: Load) => {
                p.set(x, y, z).sub(wrist).applyQuaternion(back);
                for (const [b, share] of glove.loads(p.x * s, p.y, p.z)) { load.add(bones[b], share); }
            }, (v) => { v.a = tone(CLOTH); if (part === glove.edge) { v.u = -1; v.v = -1; } });
            await task.wait();
        }
        settle(rig, side, restPose(s));
    }
}
