import { Vector3 } from "three";
import { task } from "clay";
import { SKIN, GEAR } from "../src/player/toon";
import { Sculpt, clamp, mix, smoothstep } from "./sculpt";

/**
 * Soft shade where things lie close together: cloth under the sash, a skirt under the hem above it, the inside of a sleeve, a shoulder under a lock of hair.
 * It is worked out once, in the pose she is built in, and goes into the tone of her paint (`tone` in `toon.ts`), so it turns with her and costs nothing to draw.
 */

/** Things farther off than this throw no shade here, in metres. */
const REACH = 0.060;
const CELL = 0.010;
/** Rays leave a point this far off its own surface. */
const LIFT = 0.0013;

export type Blocker = { sculpt: Sculpt; /** 1 shades fully. Less for what swings about, such as hair. */ power: number };
/** `power` 1 can take a spot all the way to the deepest shade. */
export type Shaded = { sculpt: Sculpt; power: number };

class Space {
    readonly corner: Float32Array;
    readonly power: Float32Array;
    private readonly head: Int32Array;
    private readonly item: Int32Array;
    private readonly link: Int32Array;
    private readonly lo = [1e9, 1e9, 1e9];
    private readonly size = [1, 1, 1];
    private used = 0;

    constructor(blockers: Blocker[]) {
        const corner: number[] = [], power: number[] = [], hi = [-1e9, -1e9, -1e9];
        for (const b of blockers) {
            const p = b.sculpt.position, a = b.sculpt.alpha, index = b.sculpt.index;
            for (let t = 0; t < index.length; t += 3) {
                // Gold edging lies on the cloth. Its own shade would be a dirty line all round every panel.
                if (Math.floor(a[index[t]] * 4) === GEAR) { continue; }
                for (let k = 0; k < 3; k++) {
                    const i = index[t + k] * 3;
                    for (let q = 0; q < 3; q++) { corner.push(p[i + q]); this.lo[q] = Math.min(this.lo[q], p[i + q]); hi[q] = Math.max(hi[q], p[i + q]); }
                }
                power.push(b.power);
            }
        }
        this.corner = new Float32Array(corner); this.power = new Float32Array(power);
        for (let q = 0; q < 3; q++) { this.lo[q] -= CELL; this.size[q] = Math.ceil((hi[q] - this.lo[q]) / CELL) + 2; }
        this.head = new Int32Array(this.size[0] * this.size[1] * this.size[2]).fill(-1);
        // Count first: a triangle lies in every cell its box touches.
        let total = 0;
        const box = [0, 0, 0, 0, 0, 0];
        for (let t = 0; t < power.length; t++) { this.box(t, box); total += (box[3] - box[0] + 1) * (box[4] - box[1] + 1) * (box[5] - box[2] + 1); }
        this.item = new Int32Array(total); this.link = new Int32Array(total);
        for (let t = 0; t < power.length; t++) {
            this.box(t, box);
            for (let z = box[2]; z <= box[5]; z++) { for (let y = box[1]; y <= box[4]; y++) { for (let x = box[0]; x <= box[3]; x++) {
                const c = x + this.size[0] * (y + this.size[1] * z);
                this.item[this.used] = t; this.link[this.used] = this.head[c]; this.head[c] = this.used; this.used += 1;
            } } }
        }
    }

    private box(t: number, out: number[]): void {
        for (let q = 0; q < 3; q++) {
            const a = this.corner[t * 9 + q], b = this.corner[t * 9 + 3 + q], c = this.corner[t * 9 + 6 + q];
            out[q] = Math.floor((Math.min(a, b, c) - this.lo[q]) / CELL); out[q + 3] = Math.floor((Math.max(a, b, c) - this.lo[q]) / CELL);
        }
    }

    /** How much of the light along one ray is taken: 1 by something that touches, 0 by nothing within REACH. */
    block(x: number, y: number, z: number, dx: number, dy: number, dz: number): number {
        const c = this.corner, w = this.size[0], h = this.size[1], d = this.size[2];
        const px = (x - this.lo[0]) / CELL, py = (y - this.lo[1]) / CELL, pz = (z - this.lo[2]) / CELL;
        let ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
        const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
        const gx = CELL / Math.max(1e-9, Math.abs(dx)), gy = CELL / Math.max(1e-9, Math.abs(dy)), gz = CELL / Math.max(1e-9, Math.abs(dz));
        let tx = (dx > 0 ? ix + 1 - px : px - ix) * gx, ty = (dy > 0 ? iy + 1 - py : py - iy) * gy, tz = (dz > 0 ? iz + 1 - pz : pz - iz) * gz;
        let near = REACH, power = 0, gone = 0;
        while (gone < near) {
            if (ix >= 0 && iy >= 0 && iz >= 0 && ix < w && iy < h && iz < d) {
                for (let k = this.head[ix + w * (iy + h * iz)]; k >= 0; k = this.link[k]) {
                    const i = this.item[k] * 9, ax = c[i], ay = c[i + 1], az = c[i + 2];
                    const ux = c[i + 3] - ax, uy = c[i + 4] - ay, uz = c[i + 5] - az, vx = c[i + 6] - ax, vy = c[i + 7] - ay, vz = c[i + 8] - az;
                    const qx = dy * vz - dz * vy, qy = dz * vx - dx * vz, qz = dx * vy - dy * vx, det = ux * qx + uy * qy + uz * qz;
                    if (Math.abs(det) < 1e-14) { continue; }
                    const ox = x - ax, oy = y - ay, oz = z - az, u = (ox * qx + oy * qy + oz * qz) / det;
                    if (u < 0 || u > 1) { continue; }
                    const rx = oy * uz - oz * uy, ry = oz * ux - ox * uz, rz = ox * uy - oy * ux, v = (dx * rx + dy * ry + dz * rz) / det;
                    if (v < 0 || u + v > 1) { continue; }
                    const t = (vx * rx + vy * ry + vz * rz) / det;
                    if (t > 0 && t < near) { near = t; power = this.power[this.item[k]]; }
                }
            }
            if (tx < ty && tx < tz) { gone = tx; tx += gx; ix += sx; } else if (ty < tz) { gone = ty; ty += gy; iy += sy; } else { gone = tz; tz += gz; iz += sz; }
        }
        return power * (1 - near / REACH);
    }
}

/** Ways to look, spread evenly over a ball. */
function ways(n: number): Vector3[] {
    const out: Vector3[] = [];
    for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; out.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
    return out;
}

/** Paint the shade into `shaded`. Everything in `blockers` throws it. */
export async function shadeIn(shaded: Shaded[], blockers: Blocker[]): Promise<void> {
    const space = new Space(blockers), looks = ways(56);
    await task.wait();
    for (const s of shaded) {
        const { position, normal, alpha, index } = s.sculpt, n = position.length / 3, dim = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            if (i % 250 === 249) { await task.wait(); }
            // The insides of sleeves and skirts are painted dark already.
            if ((alpha[i] * 4) % 1 < 0.21) { continue; }
            const nx = normal[i * 3], ny = normal[i * 3 + 1], nz = normal[i * 3 + 2];
            const x = position[i * 3] + nx * LIFT, y = position[i * 3 + 1] + ny * LIFT, z = position[i * 3 + 2] + nz * LIFT;
            let taken = 0, all = 0;
            for (const d of looks) {
                const face = d.x * nx + d.y * ny + d.z * nz;
                if (face < 0.08) { continue; }
                // Light comes from above, so a hem shades what hangs below it and hardly what lies over it.
                const share = face * (0.30 + 0.70 * smoothstep(-0.45, 0.75, d.y));
                all += share; taken += share * space.block(x, y, z, d.x, d.y, d.z);
            }
            dim[i] = all > 0 ? taken / all : 0;
        }
        // Even it out between neighbours.
        for (let round = 0; round < 7; round++) {
            const sum = new Float32Array(n), count = new Float32Array(n);
            for (let t = 0; t < index.length; t += 3) {
                const a = index[t], b = index[t + 1], c = index[t + 2];
                sum[a] += dim[b] + dim[c]; sum[b] += dim[a] + dim[c]; sum[c] += dim[a] + dim[b];
                count[a] += 2; count[b] += 2; count[c] += 2;
            }
            for (let i = 0; i < n; i++) { if (count[i] > 0) { dim[i] = mix(dim[i], sum[i] / count[i], 0.5); } }
            await task.wait();
        }
        for (let i = 0; i < n; i++) {
            const kind = Math.min(3, Math.floor(alpha[i] * 4)), open = alpha[i] * 4 - kind;
            // Half covered is already dark: beyond that nobody sees in.
            const k = smoothstep(0.03, 0.52, dim[i]) * s.power * (kind === GEAR ? 0.55 : kind === SKIN ? 0.75 : 1);
            alpha[i] = (kind + clamp(mix(open, 0.05, k), 0.05, 0.95)) / 4;
        }
    }
}
