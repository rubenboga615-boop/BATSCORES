import { Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clamp } from "./sculpt";

/**
 * A skirt as cloth: a net of joints, `chains` round the waist and `rows` down, that hangs from the hips, swings, and is laid over the legs. The legs are not
 * guessed: they are measured from the mesh, in slices along each thigh and shin. Works for any closed skirt whose bones are called `<name><chain>_<row>`.
 */
type Slice = { bone: Object3D; at: Vector3; r: number; now: Vector3; /** Its reach all the way round, from `ahead` toward `aside`. */ round: number[]; ahead: Vector3; aside: Vector3; aheadNow: Vector3; asideNow: Vector3; /** To the next slice. */ long: number };
const ROUND = 20;
function reach(s: Slice, way: Vector3): number { const t = (Math.atan2(way.dot(s.asideNow), way.dot(s.aheadNow)) / (Math.PI * 2) + 1) % 1 * ROUND, i = Math.floor(t), f = t - i; return s.round[i % ROUND] * (1 - f) + s.round[(i + 1) % ROUND] * f; }
export type ClothOptions = { name: string; chains: number; rows: number; hips: string; /** Cloth stays this far off the leg, metres. */ gap: number; /** Pull back to its made shape, 1/s². */ stiff: number; damping: number; air: number; /** How far the hem swings by itself, metres. */ swing: number };

const turn_ = new Quaternion(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), e = new Vector3();

/** Slices through the leg of one side: the middle and the reach of the skin that `bone` carries there. */
export function slicesOf(mesh: SkinnedMesh, top: Object3D, end: Object3D, count: number, from: number, to: number): Slice[] {
    const p = mesh.geometry.getAttribute("position"), A = top.getWorldPosition(new Vector3()), B = end.getWorldPosition(new Vector3()), along = B.clone().sub(A), long = along.length(), out: Slice[] = [];
    along.normalize();
    const side = Math.sign(A.x), into = top.matrixWorld.clone().invert(), step = (to - from) / (count - 1);
    for (let k = 0; k < count; k++) {
        const t = from + step * k, points: Vector3[] = [];
        for (let i = 0; i < p.count; i++) {
            a.fromBufferAttribute(p, i);
            if (a.x * side < 0.004 || Math.abs(b.copy(a).sub(A).dot(along) / long - t) > step * 0.55) { continue; }
            points.push(a.clone());
        }
        if (points.length < 8) { continue; }
        const lo = new Vector3(9, 9, 9), hi = lo.clone().negate();
        for (const q of points) { lo.min(q); hi.max(q); }
        const middle = lo.add(hi).multiplyScalar(0.5);
        middle.addScaledVector(along, t * long - b.copy(middle).sub(A).dot(along));
        const ahead = new Vector3(0, 0, 1); ahead.addScaledVector(along, -ahead.dot(along)).normalize();
        const aside = new Vector3().crossVectors(along, ahead), found = new Array<number>(ROUND).fill(0), turned = top.getWorldQuaternion(new Quaternion()).invert();
        let r = 0;
        for (const q of points) { b.copy(q).sub(middle); b.addScaledVector(along, -b.dot(along)); r = Math.max(r, b.length()); const i = Math.round((Math.atan2(b.dot(aside), b.dot(ahead)) / (Math.PI * 2) + 1) * ROUND) % ROUND; found[i] = Math.max(found[i], b.length()); }
        const round = found.map((x, i) => Math.max(x, 0.5 * (found[(i + 1) % ROUND] + found[(i + ROUND - 1) % ROUND]), 0.03));
        out.push({ bone: top, at: middle.applyMatrix4(into), r, now: new Vector3(), round, ahead: ahead.applyQuaternion(turned), aside: aside.applyQuaternion(turned), aheadNow: new Vector3(), asideNow: new Vector3(), long: 0.075 });
    }
    return out;
}

export class Cloth {
    private readonly bones: Object3D[][] = [];
    private readonly hips: Object3D;
    /** Where each joint was made, seen from the hips, and its turn there. */
    private readonly made: Vector3[][] = [];
    private readonly turned: Quaternion;
    private readonly at: Vector3[][] = [];
    private readonly was: Vector3[][] = [];
    private readonly goal: Vector3[][] = [];
    private readonly long: number[][] = [];
    private readonly wide: number[][] = [];
    private readonly frames: Quaternion[][] = [];
    private ready = false;
    constructor(model: Object3D, private readonly o: ClothOptions, private readonly limbs: Slice[][]) {
        model.updateMatrixWorld(true);
        this.hips = model.getObjectByName(o.hips)!;
        const into = this.hips.matrixWorld.clone().invert();
        this.turned = this.hips.getWorldQuaternion(new Quaternion());
        for (let i = 0; i < o.chains; i++) {
            this.bones.push(Array.from({ length: o.rows }, (_v, j) => model.getObjectByName(`${o.name}${i}_${j}`)!));
            this.at.push(this.bones[i].map((x) => x.getWorldPosition(new Vector3())));
            this.made.push(this.at[i].map((x) => x.clone().applyMatrix4(into)));
            this.was.push(this.at[i].map((x) => x.clone())); this.goal.push(this.at[i].map((x) => x.clone()));
            this.long.push(this.at[i].slice(1).map((x, j) => x.distanceTo(this.at[i][j])));
        }
        for (let i = 0; i < o.chains; i++) { this.wide.push(this.at[i].map((x, j) => x.distanceTo(this.at[(i + 1) % o.chains][j]))); }
        for (let i = 0; i < o.chains; i++) { this.frames.push(this.at[i].map((_x, j) => this.frame(i, j).invert())); }
    }

    /** The way the net lies at a joint: down along the chain, and round to the next one. */
    private frame(i: number, j: number): Quaternion {
        const n = this.o.chains, k = Math.min(j, this.o.rows - 2), down = this.at[i][k + 1].clone().sub(this.at[i][k]).normalize();
        const round = this.at[(i + 1) % n][j].clone().sub(this.at[(i + n - 1) % n][j]); round.addScaledVector(down, -round.dot(down)).normalize();
        return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(round, down, new Vector3().crossVectors(round, down)));
    }

    /** How far `p` has to move to be clear of the limbs, into `push`. It goes outward, as `out` says, never through a limb to its other side. */
    private clear(p: Vector3, out: Vector3, push: Vector3): boolean {
        let hit = false;
        push.set(0, 0, 0);
        for (const limb of this.limbs) {
            for (let turn = 0; turn < 2; turn++) {
                let most = 0;
                for (let s = 0; s + 1 < limb.length; s++) {
                    const A = limb[s], B = limb[s + 1]; c.copy(B.now).sub(A.now); d.copy(p).add(push).sub(A.now);
                    const wide = Math.max(A.r, B.r) + this.o.gap; if (d.lengthSq() > (wide + A.long) ** 2) { continue; }
                    const t = clamp(d.dot(c) / Math.max(1e-9, c.lengthSq()), 0, 1); d.addScaledVector(c, -t);
                    const far = d.length(), r = reach(A, d) * (1 - t) + reach(B, d) * t + this.o.gap;
                    if (far >= r) { continue; }
                    // Where the way out from the limb and the way out of the skirt agree it takes the first, else it leans to the second.
                    e.copy(d).multiplyScalar(1 / Math.max(1e-6, far)); e.addScaledVector(out, 0.35 + 1.4 * Math.max(0, 0.6 - e.dot(out))).normalize();
                    const along = d.dot(e), need = -along + Math.sqrt(Math.max(0, along * along + r * r - far * far));
                    if (need > most) { most = need; a.copy(e); }
                }
                if (most > 0) { push.addScaledVector(a, most); hit = true; }
            }
        }
        return hit;
    }

    /** `wind` is the air as she feels it, metres a second. */
    update(wind: Vector3, dt: number): void {
        const { chains: n, rows: m, stiff, damping, air } = this.o, push = new Vector3(), mid = new Vector3(), outs = this.at.map(() => new Vector3()), middle = new Vector3();
        for (let i = 0; i < n; i++) { for (let j = 0; j < m; j++) { this.goal[i][j].copy(this.made[i][j]).applyMatrix4(this.hips.matrixWorld); } }
        for (const g of this.goal) { middle.addScaledVector(g[0], 1 / n); }
        const up = new Vector3(0, 1, 0).applyQuaternion(this.hips.getWorldQuaternion(new Quaternion()).multiply(this.turned.clone().invert()));
        outs.forEach((o, i) => { o.copy(this.goal[i][0]).sub(middle); o.addScaledVector(up, -o.dot(up)).normalize().addScaledVector(up, 0.25).normalize(); });
        for (const l of this.limbs) { for (const s of l) { s.bone.getWorldQuaternion(turn_); s.aheadNow.copy(s.ahead).applyQuaternion(turn_); s.asideNow.copy(s.aside).applyQuaternion(turn_); } }
        const from = this.limbs.map((l) => l.map((s) => s.now.clone())), to = this.limbs.map((l) => l.map((s) => s.at.clone().applyMatrix4(s.bone.matrixWorld)));
        if (!this.ready) { for (let i = 0; i < n; i++) { for (let j = 0; j < m; j++) { this.at[i][j].copy(this.goal[i][j]); this.was[i][j].copy(this.goal[i][j]); } } }
        const steps = Math.max(1, Math.ceil(dt / 0.0056)), h = dt / steps, keep = Math.exp(-damping * h);
        for (let step = 1; step <= steps; step++) {
            this.limbs.forEach((l, i) => l.forEach((s, k) => { if (this.ready) { s.now.copy(from[i][k]).lerp(to[i][k], step / steps); } else { s.now.copy(to[i][k]); } }));
            for (let i = 0; i < n; i++) {
                this.at[i][0].copy(this.goal[i][0]);
                // At the waist it is sewn on, and gives only where the top of a raised leg presses.
                if (this.clear(this.at[i][0], outs[i], push)) { this.at[i][0].addScaledVector(push, Math.min(1, 0.022 / push.length())); }
                for (let j = 1; j < m; j++) {
                    const x = this.at[i][j], free = j / (m - 1);
                    a.copy(x).sub(this.was[i][j]).multiplyScalar(keep); this.was[i][j].copy(x);
                    b.copy(this.goal[i][j]).sub(x).multiplyScalar(stiff * (1.6 - free)).addScaledVector(wind, air * free);
                    x.add(a).addScaledVector(b, h * h);
                    // By itself it swings so far and no farther. Only a limb may lift it more.
                    a.copy(x).sub(this.goal[i][j]); const far = a.length(), most = this.o.swing * free; if (far > most) { x.addScaledVector(a, -(1 - (most + (far - most) * 0.80) / far)); }
                }
            }
            const before = this.at.map((l) => l.map((x) => x.clone()));
            for (let turn = 0; turn < 6; turn++) {
                // Its lifted places draw their neighbours along, so that it lies in broad folds.
                for (let i = 0; i < n; i++) { for (let j = 1; j < m; j++) {
                    const l = (i + n - 1) % n, r = (i + 1) % n;
                    a.copy(this.at[l][j]).sub(this.goal[l][j]).add(this.at[r][j]).sub(this.goal[r][j]).multiplyScalar(0.5).sub(b.copy(this.at[i][j]).sub(this.goal[i][j]));
                    this.at[i][j].addScaledVector(a, 0.10);
                } }
                for (let j = 1; j < m; j++) { for (let i = 0; i < n; i++) {
                    const p = this.at[i][j], q = this.at[(i + 1) % n][j]; a.copy(q).sub(p); const far = a.length(), rest = this.wide[i][j], want = clamp(far, rest * 0.72, rest * 1.16);
                    if (want !== far) { a.multiplyScalar((far - want) / far * 0.5); p.add(a); q.sub(a); }
                } }
                for (let i = 0; i < n; i++) { for (let j = 1; j < m; j++) { a.copy(this.at[i][j]).sub(this.at[i][j - 1]); this.at[i][j].copy(this.at[i][j - 1]).addScaledVector(a.normalize(), this.long[i][j - 1]); } }
                for (let i = 0; i < n; i++) { for (let j = 1; j < m; j++) {
                    if (this.clear(this.at[i][j], outs[i], push)) { this.at[i][j].add(push); }
                    // And between the joints, across and down.
                    const q = this.at[(i + 1) % n][j]; if (this.clear(mid.copy(this.at[i][j]).add(q).multiplyScalar(0.5), outs[i], push)) { this.at[i][j].add(push); q.add(push); }
                    if (this.clear(mid.copy(this.at[i][j]).add(this.at[i][j - 1]).multiplyScalar(0.5), outs[i], push)) { this.at[i][j].addScaledVector(push, j === 1 ? 2 : 1); if (j > 1) { this.at[i][j - 1].add(push); } }
                } }
            }
            // What a limb or a neighbour moved gains no speed by it, or the cloth would be kicked away.
            for (let i = 0; i < n; i++) { for (let j = 1; j < m; j++) { this.was[i][j].addScaledVector(a.copy(this.at[i][j]).sub(before[i][j]), 0.92); } }
        }
        this.ready = true;
        this.pose();
    }

    /** Puts the bones where the net lies. */
    private pose(): void {
        const world = new Matrix4(), above = new Matrix4(), one = new Vector3(1, 1, 1), scale = new Vector3();
        for (let i = 0; i < this.o.chains; i++) {
            above.copy(this.bones[i][0].parent!.matrixWorld);
            for (let j = 0; j < this.o.rows; j++) {
                const turn = this.frame(i, j).multiply(this.frames[i][j]).multiply(this.turned), bone = this.bones[i][j];
                world.compose(this.at[i][j], turn, one);
                above.invert().multiply(world).decompose(bone.position, bone.quaternion, scale);
                above.copy(world);
            }
        }
        this.bones.forEach((x) => x[0].updateMatrixWorld(true));
    }
}
