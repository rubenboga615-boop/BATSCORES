import { Object3D, Quaternion, Vector3 } from "three";

/**
 * Loose ends of cloth: sleeves, the bow, its tails, the cord. Every joint is a damped spring that pulls towards where the body holds it, sags towards the
 * true down, trails in the air and stays off the limb inside it. game/wind.gd does the same live, in the game.
 */
export type Loose = {
    chains: string[];
    /** Joints that move, if not all but the last. */
    joints?: number;
    /** Radians per second at the root and at the tip, and how soon it stops (1: without swinging past). */
    stiff: number; loose: number; damping: number;
    /** How much moving air pushes it, how much of true down it takes, and the furthest a joint may turn, in radians. */
    air: number; sag: number; limit: number;
    /** The limb inside: from, to, radius. */
    core?: { a: Object3D; b: Object3D; r: number };
};
const DOWN = new Vector3(0, -1, 0);
type One = { w: Loose; parent: Object3D; bones: Object3D[]; rest: Quaternion[]; reach: Vector3[]; upright: Quaternion; at: Vector3[]; speed: Vector3[] };

export class Dangle {
    private readonly all: One[] = [];
    private ready = false;
    /** Build while the model stands in the pose it was made in. */
    constructor(model: Object3D, sets: Loose[]) {
        model.updateMatrixWorld(true);
        for (const w of sets) {
            for (const name of w.chains) {
                const bones: Object3D[] = []; for (let i = 0; ; i++) { const b = model.getObjectByName(`${name}_${i}`); if (!b || i > (w.joints ?? 99)) { break; } bones.push(b); }
                if (bones.length < 2) { throw new Error("no chain called " + name); }
                const parent = bones[0].parent!, n = bones.length - 1;
                this.all.push({ w, parent, bones, rest: bones.slice(0, n).map((b) => b.quaternion.clone()), reach: bones.slice(1).map((b) => b.position.clone()), upright: parent.getWorldQuaternion(new Quaternion()).invert(), at: bones.slice(1).map(() => new Vector3()), speed: bones.slice(1).map(() => new Vector3()) });
            }
        }
    }
    update(wind: Vector3, dt: number): void {
        const steps = Math.max(1, Math.ceil(dt / 0.006)), s = dt / steps, above = new Quaternion(), held = new Quaternion(), base = new Vector3(), dir = new Vector3(), goal = new Vector3(), pull = new Vector3(), sag = new Vector3(), a = new Vector3(), b = new Vector3(), q = new Vector3(), arc = new Quaternion(), now = new Vector3();
        for (const k of this.all) {
            const w = k.w, n = k.at.length; k.parent.getWorldQuaternion(above);
            sag.copy(DOWN).sub(q.copy(DOWN).applyQuaternion(held.copy(above).multiply(k.upright))).multiplyScalar(w.sag);
            k.bones[0].getWorldPosition(base); if (w.core) { w.core.a.getWorldPosition(a); w.core.b.getWorldPosition(b).sub(a); }
            for (let i = 0; i < n; i++) {
                const x = k.at[i], v = k.speed[i], f = n === 1 ? 1 : i / (n - 1), stiff = w.stiff + (w.loose - w.stiff) * f, r = k.reach[i].length(), free = 0.5 + 0.5 * f;
                held.copy(above).multiply(k.rest[i]); dir.copy(k.reach[i]).applyQuaternion(held).normalize();
                goal.copy(dir).add(sag).normalize(); let turn = Math.acos(Math.max(-1, Math.min(1, goal.dot(dir)))); if (turn > w.limit * 0.8) { goal.lerpVectors(dir, goal, w.limit * 0.8 / turn).normalize(); }
                if (!this.ready) { x.copy(goal).multiplyScalar(r).add(base); }
                for (let c = 0; c < steps; c++) {
                    pull.copy(goal).multiplyScalar(r).add(base).sub(x).multiplyScalar(stiff * stiff).addScaledVector(v, -2 * w.damping * stiff).addScaledVector(wind, w.air * free);
                    v.addScaledVector(pull, s); now.copy(x).addScaledVector(v, s).sub(base).normalize();
                    turn = Math.acos(Math.max(-1, Math.min(1, now.dot(dir)))); if (turn > w.limit) { now.lerpVectors(dir, now, w.limit / turn).normalize(); }
                    now.multiplyScalar(r).add(base);
                    if (w.core) { const t = Math.max(0, now.clone().sub(a).dot(b) / b.lengthSq()); q.copy(a).addScaledVector(b, t); const far = now.distanceTo(q); if (far < w.core.r) { now.sub(q).multiplyScalar(w.core.r / Math.max(1e-5, far)).add(q).sub(base).setLength(r).add(base); } }
                    v.copy(now).sub(x).multiplyScalar(1 / s); x.copy(now);
                }
                now.copy(x).sub(base).normalize(); arc.setFromUnitVectors(dir, now); held.premultiply(arc);
                k.bones[i].quaternion.copy(above.invert()).multiply(held); above.copy(held); base.copy(x);
            }
        }
        this.ready = true;
    }
}
