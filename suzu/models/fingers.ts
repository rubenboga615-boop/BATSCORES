import { Quaternion, Vector3 } from "three";

/**
 * Her hands as bones: where the joints lie and how they fold. Everything is said for the left hand laid flat, in metres from the wrist:
 * out along the fingers, up from the back of the hand, and toward the first finger's side. The right hand is its mirror image.
 * `hands.ts` shapes the gloves round the same numbers and `rig.ts` binds them in `openPose(side, EASE)`. In the model she leaves the bench with, they hang in `restPose`.
 */
export const FINGERS = ["index", "middle", "ring", "pinky", "thumb"];
/** Three joints and the tip of each finger. */
export const FLAT: number[][][] = [
    [[0.0640, 0.0005, 0.0200], [0.0990, 0.0005, 0.0200], [0.1205, 0.0005, 0.0200], [0.1400, 0.0005, 0.0200]],
    [[0.0670, 0.0020, 0.0066], [0.1055, 0.0020, 0.0066], [0.1295, 0.0020, 0.0066], [0.1500, 0.0020, 0.0066]],
    [[0.0635, 0.0010, -0.0067], [0.0990, 0.0010, -0.0067], [0.1215, 0.0010, -0.0067], [0.1415, 0.0010, -0.0067]],
    [[0.0575, -0.0015, -0.0190], [0.0855, -0.0015, -0.0190], [0.1025, -0.0015, -0.0190], [0.1200, -0.0015, -0.0190]],
    [[0.0120, -0.0060, 0.0120], [0.0430, -0.0180, 0.0280], [0.0655, -0.0250, 0.0370], [0.0840, -0.0285, 0.0420]],
];
/** How thick each finger is at its three joints and at the tip (radius). */
export const GIRTH: number[][] = [
    [0.0074, 0.0064, 0.0056, 0.0036], [0.0076, 0.0066, 0.0057, 0.0037], [0.0073, 0.0063, 0.0055, 0.0035], [0.0065, 0.0055, 0.0048, 0.0031], [0.0128, 0.0083, 0.0070, 0.0042],
];
/** How far the fingers are curled in the pose the gloves are shaped in. */
export const EASE = 0.20;

const DEG = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/** How each joint has turned from the flat hand, `[finger][joint]`, in the axes of the palm. */
export type HandPose = Quaternion[][];

/**
 * Folds a hand. `s` is 1 for the left and -1 for the right. Each finger, first to little: degrees it is spread toward the thumb, degrees it bends at each of its
 * three joints, and degrees it leans toward the thumb once it is bent. `thumb`: which way its three bones point.
 */
function folded(s: number, fingers: number[][], thumb: number[][]): HandPose {
    const out = fingers.map((f: number[]): Quaternion[] => {
        const at = new Quaternion().setFromAxisAngle(X, -(f.length > 4 ? f[4] : 0) * DEG).multiply(new Quaternion().setFromAxisAngle(Y, -f[0] * s * DEG)), row: Quaternion[] = [];
        for (let k = 1; k < 4; k++) { at.multiply(new Quaternion().setFromAxisAngle(Z, -s * f[k] * DEG)); row.push(at.clone()); }
        return row;
    });
    out.push(thumb.map((way: number[], k: number): Quaternion => {
        const from = new Vector3().fromArray(FLAT[4][k + 1]).sub(new Vector3().fromArray(FLAT[4][k])).normalize(), to = new Vector3().fromArray(way).normalize();
        from.x *= s; to.x *= s;
        return new Quaternion().setFromUnitVectors(from, to);
    }));
    return out;
}

/** An open hand with the fingers fanned, `curl` 0 straight to 1 closed. */
export function openPose(s: number, curl: number): HandPose {
    const more = [0.75, 0.95, 1.10, 1.25], fan = [6.5, 0.5, -5.5, -12];
    return folded(s, more.map((m: number, f: number) => [fan[f], 70 * curl * m, 80 * curl * m, 50 * curl * m]), [[31, -12, 16], [22.5, -7, 9], [18.5, -3.5, 5]]);
}
/** Hanging at her side: each finger a little more curled than the one before it, the thumb in front of the palm. */
export function restPose(s: number): HandPose {
    return folded(s, [[0.5, 24, 20, 12], [0, 32, 28, 16, 1], [0, 39, 34, 20, 3], [-1, 44, 38, 22, 6]], [[31, -17, 9], [25, -7, 1], [19, -1.5, -2.5]]);
}
/** A raised palm: flat, the fingers a little apart. */
export function palmPose(s: number): HandPose {
    return folded(s, [[6, 1, 4, 2], [1.5, 0, 3, 2], [-3.5, 2, 5, 3], [-10, 5, 7, 4]], [[28, -9, 22], [19, -5, 14], [16, -2, 9]]);
}
export function fistPose(s: number): HandPose {
    return folded(s, [[0, 84, 120, 82, 2], [0, 86, 120, 82, 4], [0, 86, 116, 78, 8], [0, 84, 108, 70, 13]], [[26, -19, 17], [15, -15, -8], [9, -4, -16.5]]);
}
/** The first finger out, to press a button or point. */
export function pointPose(s: number): HandPose {
    return folded(s, [[0, 6, 8, 5], [0, 85, 120, 82, 3], [0, 86, 116, 78, 7], [0, 84, 108, 70, 12]], [[25, -20, 14], [15, -15, -12], [8, -3, -17]]);
}
/**
 * Round the grip of a pistol, whose barrel points along the fingers of the flat hand. The middle of the grip lies about 0.047 m out from the wrist and 0.027 m
 * under the palm and runs from the first finger's side to the little finger's. `trigger` 0 leaves the first finger straight along the frame, 1 pulls it.
 */
export function gripPose(s: number, trigger: number): HandPose {
    return folded(s, [[2, 14 + 22 * trigger, 14 + 34 * trigger, 8 + 12 * trigger], [0, 58, 74, 40, 1], [0, 60, 76, 42, 4], [0, 60, 74, 42, 8]], [[24, -17, 22], [22, -11, 3], [19, -3, -3]]);
}

/** Where the joints of the left hand lie in a pose. */
export function jointsOf(pose: HandPose): Vector3[][] {
    return FLAT.map((row: number[][], f: number): Vector3[] => {
        const at = new Vector3().fromArray(row[0]), out = [at.clone()];
        for (let k = 0; k < 3; k++) { at.add(new Vector3().fromArray(row[k + 1]).sub(new Vector3().fromArray(row[k])).applyQuaternion(pose[f][k])); out.push(at.clone()); }
        return out;
    });
}
