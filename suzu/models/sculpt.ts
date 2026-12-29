import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Mesh, Uint16BufferAttribute, Uint32BufferAttribute, Vector2, Vector3 } from "three";
import * as s from "clay/modeling";

/** One vertex while it is being painted: world position (metres, Y up, character faces +Z), normal, uv and linear colour. */
export type Vertex = { x: number; y: number; z: number; nx: number; ny: number; nz: number; u: number; v: number; r: number; g: number; b: number; /** Fourth number of the colour. */ a: number };
export type Paint = (p: Vertex) => void;

/** How a part follows the skeleton: one bone, or a distance blend over several bone segments. */
/** `at` weighs the whole part at one point, which keeps small stiff parts such as leaves from bending. */
export type Follow = { bones: number[]; power: number; at?: Vector3 };
export type Segment = { ax: number; ay: number; az: number; bx: number; by: number; bz: number };

/** Triangles lifted out of a modelled part so they can be stamped many times. */
export type Stamp = { position: number[]; normal: number[]; uv: number[]; index: number[] };

const at = new Vector3();
const nor = new Vector3();

export function stamp(part: s.Part): Stamp {
    const mesh = part.mesh;
    if (!(mesh instanceof Mesh)) { throw new Error("stamp needs a single mesh: " + part.name); }
    mesh.updateMatrixWorld(true);
    const world = mesh.matrixWorld;
    const geometry = mesh.geometry;
    const p = geometry.getAttribute("position")!;
    const n = geometry.getAttribute("normal")!;
    const t = geometry.getAttribute("uv");
    const out: Stamp = { position: [], normal: [], uv: [], index: [] };
    // Modelled parts repeat a vertex for every triangle. Share the identical ones.
    const seen = new Map<string, number>();
    const slot: number[] = [];
    for (let i = 0; i < p.count; i++) {
        at.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(world);
        nor.set(n.getX(i), n.getY(i), n.getZ(i)).transformDirection(world);
        const u = t === undefined ? 0 : t.getX(i), v = t === undefined ? 0 : t.getY(i);
        const key = `${Math.round(at.x * 2e5)},${Math.round(at.y * 2e5)},${Math.round(at.z * 2e5)},${Math.round(nor.x * 50)},${Math.round(nor.y * 50)},${Math.round(nor.z * 50)},${Math.round(u * 500)},${Math.round(v * 500)}`;
        let k = seen.get(key);
        if (k === undefined) {
            k = out.position.length / 3;
            seen.set(key, k);
            out.position.push(at.x, at.y, at.z);
            out.normal.push(nor.x, nor.y, nor.z);
            out.uv.push(u, v);
        }
        slot.push(k);
    }
    const index = geometry.getIndex();
    if (index !== undefined && index !== null) {
        for (let i = 0; i < index.count; i++) { out.index.push(slot[index.getX(i)]); }
    } else {
        for (const k of slot) { out.index.push(k); }
    }
    s.remove(part);
    return out;
}

/** Modelled primitives stand on the ground. Move one so its middle is the origin. */
export function centred(part: s.Part): Stamp {
    const out = stamp(part);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < out.position.length; i++) {
        lo[i % 3] = Math.min(lo[i % 3], out.position[i]);
        hi[i % 3] = Math.max(hi[i % 3], out.position[i]);
    }
    for (let i = 0; i < out.position.length; i++) { out.position[i] -= (lo[i % 3] + hi[i % 3]) / 2; }
    return out;
}

/** Drop triangles whose centre fails a test, for openings such as the hood's face hole. */
export function trim(source: Stamp, keep: (x: number, y: number, z: number) => boolean): Stamp {
    const kept: number[] = [];
    const p = source.position;
    for (let t = 0; t < source.index.length; t += 3) {
        const a = source.index[t] * 3, b = source.index[t + 1] * 3, c = source.index[t + 2] * 3;
        if (keep((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3)) {
            kept.push(a / 3, b / 3, c / 3);
        }
    }
    return { position: source.position, normal: source.normal, uv: source.uv, index: kept };
}

/** Collects many painted parts into one mesh. */
export class Sculpt {
    readonly position: number[] = [];
    readonly normal: number[] = [];
    readonly uv: number[] = [];
    readonly color: number[] = [];
    readonly alpha: number[] = [];
    readonly index: number[] = [];
    readonly joint: number[] = [];
    readonly weight: number[] = [];
    private readonly segments: Segment[];

    constructor(segments: Segment[]) {
        this.segments = segments;
    }

    add(part: s.Part, color: Color, follow: Follow, paint?: Paint, matrix?: Matrix4, smooth = false): void {
        this.stamp(stamp(part), color, follow, paint, matrix, smooth);
    }

    stamp(source: Stamp, color: Color, follow: Follow, paint?: Paint, matrix?: Matrix4, smooth = false): void {
        const base = this.position.length / 3;
        const count = source.position.length / 3;
        const p: Vertex = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, r: 0, g: 0, b: 0, a: 1 };
        for (let i = 0; i < count; i++) {
            at.set(source.position[i * 3], source.position[i * 3 + 1], source.position[i * 3 + 2]);
            nor.set(source.normal[i * 3], source.normal[i * 3 + 1], source.normal[i * 3 + 2]);
            if (matrix !== undefined) {
                at.applyMatrix4(matrix);
                nor.transformDirection(matrix);
            }
            p.x = at.x; p.y = at.y; p.z = at.z;
            p.nx = nor.x; p.ny = nor.y; p.nz = nor.z;
            p.u = source.uv[i * 2]; p.v = source.uv[i * 2 + 1];
            p.r = color.r; p.g = color.g; p.b = color.b; p.a = 1;
            if (paint !== undefined) { paint(p); }
            this.position.push(p.x, p.y, p.z);
            this.normal.push(p.nx, p.ny, p.nz);
            this.uv.push(p.u, p.v);
            this.color.push(p.r, p.g, p.b);
            this.alpha.push(p.a);
            const from = follow.at;
            if (from !== undefined) { this.weigh(from.x, from.y, from.z, follow); } else { this.weigh(p.x, p.y, p.z, follow); }
        }
        const start = this.index.length;
        for (const i of source.index) { this.index.push(base + i); }
        if (smooth) { this.smooth(base, start); }
    }

    /** Append triangles that already carry their own joints and weights. */
    skinned(source: Stamp, joints: number[], weights: number[], color: Color, paint?: Paint): void {
        const follow: Follow = { bones: [0], power: 1 };
        const first = this.joint.length;
        this.stamp(source, color, follow, paint);
        for (let i = 0; i < joints.length; i++) {
            this.joint[first + i] = joints[i];
            this.weight[first + i] = weights[i];
        }
    }

    /** Recompute normals after a paint moved vertices, welding vertices that share a position across a UV seam. */
    private smooth(base: number, start: number): void {
        const count = this.position.length / 3 - base;
        const slot: number[] = [];
        const lookup = new Map<string, number>();
        const sum: number[] = [];
        for (let i = 0; i < count; i++) {
            const k = (base + i) * 3;
            const key = `${Math.round(this.position[k] * 20000)},${Math.round(this.position[k + 1] * 20000)},${Math.round(this.position[k + 2] * 20000)}`;
            let id = lookup.get(key);
            if (id === undefined) {
                id = sum.length / 3;
                lookup.set(key, id);
                sum.push(0, 0, 0);
            }
            slot.push(id);
        }
        for (let t = start; t < this.index.length; t += 3) {
            const a = this.index[t] * 3, b = this.index[t + 1] * 3, c = this.index[t + 2] * 3;
            const p = this.position;
            const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
            const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            for (const v of [a, b, c]) {
                const q = slot[v / 3 - base] * 3;
                sum[q] += nx; sum[q + 1] += ny; sum[q + 2] += nz;
            }
        }
        for (let i = 0; i < count; i++) {
            const q = slot[i] * 3;
            const length = Math.max(1e-12, Math.sqrt(sum[q] * sum[q] + sum[q + 1] * sum[q + 1] + sum[q + 2] * sum[q + 2]));
            const k = (base + i) * 3;
            this.normal[k] = sum[q] / length;
            this.normal[k + 1] = sum[q + 1] / length;
            this.normal[k + 2] = sum[q + 2] / length;
        }
    }

    private weigh(x: number, y: number, z: number, follow: Follow): void {
        const joints = [0, 0, 0, 0];
        const weights = [0, 0, 0, 0];
        if (follow.bones.length === 1) {
            joints[0] = follow.bones[0];
            weights[0] = 1;
        } else {
            for (const bone of follow.bones) {
                const q = this.segments[bone];
                const dx = q.bx - q.ax, dy = q.by - q.ay, dz = q.bz - q.az;
                const span = Math.max(1e-9, dx * dx + dy * dy + dz * dz);
                const t = Math.max(0, Math.min(1, ((x - q.ax) * dx + (y - q.ay) * dy + (z - q.az) * dz) / span));
                const ex = x - q.ax - dx * t, ey = y - q.ay - dy * t, ez = z - q.az - dz * t;
                const w = Math.pow(Math.max(0.0004, ex * ex + ey * ey + ez * ez), -follow.power / 2);
                let low = 0;
                for (let k = 1; k < 4; k++) { if (weights[k] < weights[low]) { low = k; } }
                if (w > weights[low]) { weights[low] = w; joints[low] = bone; }
            }
            const total = weights[0] + weights[1] + weights[2] + weights[3];
            for (let k = 0; k < 4; k++) { weights[k] /= total; }
        }
        this.joint.push(joints[0], joints[1], joints[2], joints[3]);
        this.weight.push(weights[0], weights[1], weights[2], weights[3]);
    }

    get triangles(): number { return this.index.length / 3; }

    /** Only the vertices the triangles still use. */
    geometry(skinned: boolean): BufferGeometry {
        const remap = new Map<number, number>();
        const order: number[] = [];
        const index: number[] = [];
        for (const i of this.index) {
            let k = remap.get(i);
            if (k === undefined) { k = order.length; remap.set(i, k); order.push(i); }
            index.push(k);
        }
        const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], joint: number[] = [], weight: number[] = [];
        for (const i of order) {
            position.push(this.position[i * 3], this.position[i * 3 + 1], this.position[i * 3 + 2]);
            normal.push(this.normal[i * 3], this.normal[i * 3 + 1], this.normal[i * 3 + 2]);
            uv.push(this.uv[i * 2], this.uv[i * 2 + 1]);
            color.push(this.color[i * 3], this.color[i * 3 + 1], this.color[i * 3 + 2], this.alpha[i]);
            for (let k = 0; k < 4; k++) { joint.push(this.joint[i * 4 + k]); weight.push(this.weight[i * 4 + k]); }
        }
        const out = new BufferGeometry();
        out.setAttribute("position", new Float32BufferAttribute(position, 3));
        out.setAttribute("normal", new Float32BufferAttribute(normal, 3));
        out.setAttribute("uv", new Float32BufferAttribute(uv, 2));
        out.setAttribute("color", new Float32BufferAttribute(color, 4));
        if (skinned) {
            out.setAttribute("skinIndex", new Uint16BufferAttribute(joint, 4));
            out.setAttribute("skinWeight", new Float32BufferAttribute(weight, 4));
        }
        out.setIndex(new Uint32BufferAttribute(index, 1));
        return out;
    }
}

/* ---------- small maths ---------- */

export function clamp(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }
export function mix(a: number, b: number, t: number): number { return a + (b - a) * t; }
export function smoothstep(a: number, b: number, v: number): number {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
}
export function bump(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): number {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
    return Math.exp(-(a * a + b * b + c * c));
}

function hash(x: number, y: number, z: number): number {
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return h - Math.floor(h);
}

export function noise(x: number, y: number, z: number): number {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
    const a = mix(mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), ux), mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), ux), uy);
    const b = mix(mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), ux), mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), ux), uy);
    return mix(a, b, uz) * 2 - 1;
}

/** Repeatable random numbers, so every bake gives the same model. */
export class Dice {
    private state: number;
    constructor(seed: number) { this.state = seed; }
    next(): number {
        this.state = (this.state * 16807) % 2147483647;
        return this.state / 2147483647;
    }
    range(a: number, b: number): number { return a + (b - a) * this.next(); }
}

/* ---------- modelling helpers in the character's own axes (Y up, facing +Z) ---------- */

let serial = 0;
function label(name: string): string {
    serial += 1;
    return name + serial;
}

/** Horizontal ring at height y. */
export type Ring = { y: number; w: number; d: number; x?: number; z?: number; power?: number };

export function tower(name: string, rings: Ring[]): s.Part {
    return s.loft(label(name), rings.map((r) => s.station(r.y, r.w, r.d, r.x ?? 0, -(r.z ?? 0), r.power ?? 2)));
}

export function toModel(points: Vector3[]): Vector3[] {
    return points.map((p) => new Vector3(p.x, -p.z, p.y));
}

/** Round, tapering branch through points. `tip` is the end thickness as a share of `diameter`. */
export function branch(name: string, points: Vector3[], diameter: number, tip: number, squash = 1): s.Part {
    const path = s.spline(toModel(points));
    if (!(path instanceof s.Path)) { throw new Error("branch needs an open path"); }
    return s.sweep(label(name), squash === 1 ? s.circle(diameter) : s.ellipse(diameter, diameter * squash), path, { scale: tip });
}

/** Closed or open strap: a rounded rectangle swept along points. */
export function strap(name: string, points: Vector3[], width: number, thick: number): s.Part {
    const path = s.spline(toModel(points));
    if (!(path instanceof s.Path)) { throw new Error("strap needs an open path"); }
    return s.sweep(label(name), s.rect(width, thick, thick * 0.4), path);
}

/** Pointed leaf along +Y from the origin, one unit long, with a raised midrib. Faces +Z. */
export function leafStamp(width: number): Stamp {
    const made: s.Part[] = [];
    s.detail(6, () => {
        const w = (t: number): number => Math.max(0.012, width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.9));
        const spots = [0, 0.14, 0.36, 0.62, 0.86, 1];
        const plan = spots.map((t) => new Vector2(t, w(t)));
        const top = spots.map((t) => new Vector2(t, 0.006 + 0.10 * w(t)));
        const low = spots.map((t) => new Vector2(t, -0.004));
        made.push(s.body(label("leaf"), plan, top, low, 1.5));
    });
    const flat = stamp(made[0]);
    // The outline lies on the ground pointing backward. Stand it up.
    for (let i = 0; i < flat.position.length; i += 3) {
        const y = flat.position[i + 1], ny = flat.normal[i + 1];
        flat.position[i + 1] = -flat.position[i + 2]; flat.position[i + 2] = y;
        flat.normal[i + 1] = -flat.normal[i + 2]; flat.normal[i + 2] = ny;
    }
    return flat;
}

const basisX = new Vector3();
const basisY = new Vector3();
const basisZ = new Vector3();

/** Place something that grows along +Y and faces +Z: base, growth direction, facing hint, length. */
export function aim(base: Vector3, grow: Vector3, face: Vector3, length: number): Matrix4 {
    basisY.copy(grow).normalize();
    basisX.crossVectors(basisY, face).normalize();
    basisZ.crossVectors(basisX, basisY);
    return new Matrix4().makeBasis(basisX.clone().multiplyScalar(length), basisY.clone().multiplyScalar(length), basisZ.clone().multiplyScalar(length)).setPosition(base.x, base.y, base.z);
}
