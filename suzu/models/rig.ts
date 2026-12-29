import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { EASE, FINGERS, FLAT, HandPose, openPose } from "./fingers";
import { Segment } from "./sculpt";

/**
 * Her skeleton: the bones of `bones.ts`, put where the reference drawings have the joints. She is 1.70 m tall and 6.6 heads high.
 * Rest directions do not change, so clips made for Clay's starter mannequin still turn her the right way.
 */
/** Rest place of each bone with the arms straight out, in metres (Y up, facing +Z, her left is +X). The right side mirrors the left. */
const PLACES: Record<string, number[]> = {
    pelvis: [0, 0.900, 0.014], spine_01: [0, 1.010, 0.022], spine_02: [0, 1.105, 0.024], spine_03: [0, 1.220, 0.010],
    neck_01: [0, 1.374, -0.024], Head: [0, 1.446, -0.006],
    clavicle_l: [0.016, 1.350, 0.010], upperarm_l: [0.128, 1.348, -0.038], lowerarm_l: [0.368, 1.348, -0.042], hand_l: [0.594, 1.348, -0.038],
    thigh_l: [0.085, 0.905, 0.024], calf_l: [0.076, 0.512, 0.012], foot_l: [0.063, 0.122, -0.030], ball_l: [0.063, 0.028, 0.080], ball_leaf_l: [0.063, 0.020, 0.146],
};
export const UPPER_ARM = 0.240;
export const FOREARM = 0.226;
export const THIGH = 0.393;
export const SHIN = 0.392;
/** How much larger her head and hair are than they are modelled. The bone carries it, so nothing else moves. */
export const HEAD = 1.12;
/** Degrees her arms hang below straight out while the mesh is bound, close to how she carries them, so that the shoulders bend little. */
export const ARMS_DOWN = 60;

export type Rig = {
    bones: Map<string, Bone>;
    joints: Bone[];
    inverses: Matrix4[];
    segments: Segment[];
    /** Index of a bone by name. */
    id: Map<string, number>;
    /** How her fingers are folded in the bound pose: left, right. */
    grips: HandPose[];
    /** The turns of the finger bones when the hands lie flat, for the clips. */
    flat: Map<string, Quaternion>;
    root: Bone;
};

function fingerPlace(name: string): Vector3 | undefined {
    const right = name.endsWith("_r"), f = FINGERS.indexOf(name.split("_")[0]), k = Number(name.split("_")[1]) - 1;
    if (f < 0 || !(k >= 0 && k < 4)) { return undefined; }
    const at = new Vector3().fromArray(FLAT[f][k]);
    if (right) { at.x = -at.x; }
    return at.add(placeOf(right ? "hand_r" : "hand_l")!);
}

function placeOf(name: string): Vector3 | undefined {
    const right = name.endsWith("_r"), p = PLACES[right ? name.slice(0, name.length - 2) + "_l" : name];
    return p === undefined ? undefined : new Vector3(right ? -p[0] : p[0], p[1], p[2]);
}

/** Where the joints of her arms lie in the bound pose. */
export function boundArms(): Map<string, Vector3> {
    const out = new Map<string, Vector3>(), down = ARMS_DOWN * Math.PI / 180, z = new Vector3(0, 0, 1);
    for (const tag of ["_l", "_r"]) {
        const top = placeOf("upperarm" + tag)!;
        for (const n of ["upperarm", "lowerarm", "hand"]) { out.set(n + tag, placeOf(n + tag)!.sub(top).applyAxisAngle(z, tag === "_l" ? -down : down).add(top)); }
    }
    return out;
}

/** Bones by name. */
export function bonesOf(root: Object3D): Map<string, Bone> {
    const bones = new Map<string, Bone>();
    root.traverse((o: Object3D): void => { if (o instanceof Bone) { bones.set(o.name, o); } });
    return bones;
}

/** Puts every joint in its place. Leaves the arms straight out. */
export function reshape(root: Object3D): Map<string, Bone> {
    const bones = bonesOf(root);
    const visit = (o: Object3D, inHand: boolean): void => {
        const place = placeOf(o.name), parent = o.parent;
        if (o instanceof Bone && place !== undefined && parent !== undefined && parent !== null) {
            o.position.copy(parent.worldToLocal(place));
        } else if (inHand && parent !== undefined && parent !== null) {
            const at = fingerPlace(o.name);
            if (at !== undefined) { o.position.copy(parent.worldToLocal(at)); }
        }
        o.updateMatrixWorld(true);
        const below = inHand || o.name === "hand_l" || o.name === "hand_r";
        for (const child of o.children) { visit(child, below); }
    };
    visit(root, false);
    root.updateMatrixWorld(true);
    return bones;
}

/** Two extra bones for each knee: one on the joint, one in the hollow behind it. `src/player/knees.ts` moves them. */
export function kneeChains(): Chain[] {
    return ["l", "r"].map((tag: string): Chain => { const at = placeOf("calf_" + tag)!; return { name: "knee_" + tag, parent: "thigh_" + tag, points: [at, at.clone().add(new Vector3(0, 0, -0.053))] }; });
}

export function turnWorld(bone: Bone, turn: Quaternion): void {
    const parent = bone.parent;
    if (parent === undefined || parent === null) { throw new Error("bone has no parent"); }
    const world = turn.clone().multiply(bone.getWorldQuaternion(new Quaternion()));
    bone.quaternion.copy(parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));
    bone.updateMatrixWorld(true);
}

/** Builds her rig and leaves it in the bound pose. `chains` are extra bones for hair and cloth: name, parent, and points in the bound pose. */
export type Chain = { name: string; parent: string; points: Vector3[] };
export function buildRig(root: Object3D, own: Bone[], chains: Chain[], late?: (rig: Rig) => Chain[]): Rig {
    root.updateMatrixWorld(true);
    const bones = reshape(root), joints = [...own];
    const down = ARMS_DOWN * Math.PI / 180, z = new Vector3(0, 0, 1), flat = new Map<string, Quaternion>(), rest = new Map<string, Quaternion>(), grips = [openPose(1, EASE), openPose(-1, EASE)];
    const each = (go: (name: string, side: number, f: number, k: number) => void): void => { for (let side = 0; side < 2; side++) { for (let f = 0; f < 5; f++) { for (let k = 0; k < 3; k++) { go(`${FINGERS[f]}_0${k + 1}${side === 0 ? "_l" : "_r"}`, side, f, k); } } } };
    each((name) => { const b = bones.get(name)!; flat.set(name, b.quaternion.clone()); rest.set(name, b.getWorldQuaternion(new Quaternion())); });
    turnWorld(bones.get("upperarm_l")!, new Quaternion().setFromAxisAngle(z, -down));
    turnWorld(bones.get("upperarm_r")!, new Quaternion().setFromAxisAngle(z, down));
    root.updateMatrixWorld(true);
    // Both hands are bound at ease.
    each((name, side, f, k) => {
        const b = bones.get(name)!, above = b.parent!, turn = new Quaternion().setFromAxisAngle(z, side === 0 ? -down : down).multiply(grips[side][f][k]).multiply(rest.get(name)!);
        b.quaternion.copy(above.getWorldQuaternion(new Quaternion()).invert().multiply(turn));
        b.updateMatrixWorld(true);
    });
    const hang = (c: Chain): void => {
        let above: Object3D = bones.get(c.parent)!;
        for (let i = 0; i < c.points.length; i++) {
            const b = new Bone();
            b.name = `${c.name}_${i}`;
            b.position.copy(above.worldToLocal(c.points[i].clone()));
            above.add(b);
            b.updateMatrixWorld(true);
            joints.push(b);
            bones.set(b.name, b);
            above = b;
        }
    };
    chains.forEach(hang);
    const id = new Map<string, number>(), segments: Segment[] = [], inverses: Matrix4[] = [];
    for (let i = 0; i < joints.length; i++) {
        const bone = joints[i];
        id.set(bone.name, i);
        inverses.push(bone.matrixWorld.clone().invert());
        const a = bone.getWorldPosition(new Vector3()), e = new Vector3(0, 0.03, 0).applyMatrix4(bone.matrixWorld);
        for (const child of bone.children) { if (child instanceof Bone) { e.copy(child.getWorldPosition(new Vector3())); break; } }
        if (bone.name === "Head") { e.set(0, 1.69, -0.004); }
        if (bone.name === "spine_03") { e.set(0, 1.36, -0.020); }
        if (bone.name === "pelvis") { e.set(0, 1.000, 0.020); }
        segments.push({ ax: a.x, ay: a.y, az: a.z, bx: e.x, by: e.y, bz: e.z });
    }
    const rig = { bones, joints, inverses, segments, id, grips, flat, root: bones.get("root")! };
    // Chains laid out on her figure, which needs the rest of the rig first.
    for (const c of late?.(rig) ?? []) { const from = joints.length; hang(c); for (let i = from; i < joints.length; i++) { const b = joints[i], a = b.getWorldPosition(new Vector3()); id.set(b.name, i); inverses.push(b.matrixWorld.clone().invert()); segments.push({ ax: a.x, ay: a.y, az: a.z, bx: a.x, by: a.y - 0.03, bz: a.z }); } }
    return rig;
}
