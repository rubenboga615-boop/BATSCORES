import { Color, Vector3 } from "three";
import { tone } from "../src/player/toon";
import { table } from "./form";
import { Paint, Sculpt, Stamp, Vertex, clamp, mix } from "./sculpt";

/** Tools every part of her is built with: which bones carry a point, and how it is painted. */

export const TAU = Math.PI * 2;
/** The colours she shares between parts, as sampled from the drawings. */
export const FLESH = new Color(0xfcdccb);
export const BLUSH = new Color(0xf6b49c);
export const WHITE = new Color(0xeceaf2);
export const BLACK = new Color(0x2b2e38);
export const LEATHER = new Color(0x6b3f2a);
export const STEEL = new Color(0x9a9ead);
export const SLATE = new Color(0x3b2b3a);
export const BLUE = new Color(0x3f63b8);

/** A plain spot: no drawing of the part's own sheet or shader lies on it. `u` below -0.5 says so. */
export function plain(kind: number, open = 0.5, more?: Paint): Paint {
    return (p) => { p.u = -1; p.v = -1; p.a = tone(kind, open); if (more !== undefined) { more(p); } };
}
export function toward(p: Vertex, c: Color, k: number): void { p.r = mix(p.r, c.r, k); p.g = mix(p.g, c.g, k); p.b = mix(p.b, c.b, k); }

/** Which bones carry a point, and how much. The four strongest are kept. */
export class Load {
    private readonly bones: number[] = [];
    private readonly shares: number[] = [];
    clear(): void { this.bones.length = 0; this.shares.length = 0; }
    add(bone: number, share: number): void { if (share > 0.001) { this.bones.push(bone); this.shares.push(share); } }
    write(joints: number[], weights: number[]): void {
        let total = 0;
        const from = joints.length;
        for (let k = 0; k < 4; k++) {
            let best = -1;
            for (let i = 0; i < this.shares.length; i++) { if (this.shares[i] > 0 && (best < 0 || this.shares[i] > this.shares[best])) { best = i; } }
            if (best < 0) { joints.push(0); weights.push(0); continue; }
            joints.push(this.bones[best]); weights.push(this.shares[best]); total += this.shares[best];
            this.shares[best] = 0;
        }
        for (let k = 0; k < 4; k++) { weights[from + k] /= Math.max(1e-9, total); }
    }
}
export type Hang = (x: number, y: number, z: number, u: number, v: number, load: Load) => void;

/** Put a shape on the skeleton, `hang` saying which bones carry each point. */
export function attach(to: Sculpt, shape: Stamp, color: Color, hang: Hang, paint: Paint): void {
    const joints: number[] = [], weights: number[] = [], load = new Load(), n = shape.position.length / 3;
    for (let i = 0; i < n; i++) {
        load.clear();
        hang(shape.position[i * 3], shape.position[i * 3 + 1], shape.position[i * 3 + 2], shape.uv[i * 2], shape.uv[i * 2 + 1], load);
        load.write(joints, weights);
    }
    to.skinned(shape, joints, weights, color, paint);
}
export function on(bone: number): Hang { return (_x, _y, _z, _u, _v, load) => { load.add(bone, 1); }; }

/** A table made quick to read: 400 steps of it. */
export function quick(rows: number[][], column: number): (x: number) => number {
    const lo = rows[0][0], hi = rows[rows.length - 1][0], out = new Float32Array(402);
    for (let i = 0; i < 402; i++) { out[i] = table(rows, lo + (hi - lo) * i / 400, column); }
    return (x) => { const t = clamp((x - lo) / (hi - lo), 0, 1) * 400, i = Math.floor(t); return out[i] + (out[i + 1] - out[i]) * (t - i); };
}

/** Gives the triangles whose three corners all pass their own copies of those corners, marked by u = 1, so that they can carry another drawing. */
function apart(s: Stamp, pick: (x: number, y: number, z: number) => boolean): Stamp {
    const n = s.position.length / 3, copy = new Int32Array(n).fill(-1), inside = (i: number): boolean => pick(s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]);
    for (let t = 0; t < s.index.length; t += 3) {
        if (!inside(s.index[t]) || !inside(s.index[t + 1]) || !inside(s.index[t + 2])) { continue; }
        for (let k = t; k < t + 3; k++) {
            const i = s.index[k];
            if (copy[i] < 0) {
                copy[i] = s.position.length / 3;
                for (let c = 0; c < 3; c++) { s.position.push(s.position[i * 3 + c]); s.normal.push(s.normal[i * 3 + c]); }
                s.uv.push(1, 0);
            }
            s.index[k] = copy[i];
        }
    }
    return s;
}

/** A flat cut stone: a lozenge with a raised middle. */
export function gemStamp(at: Vector3, up: Vector3, out: Vector3, w: number, h: number, deep: number): Stamp {
    const side = new Vector3().crossVectors(up, out).normalize(), s: Stamp = { position: [], normal: [], uv: [], index: [] };
    const corner = [[0, h], [-w, 0], [0, -h], [w, 0]].map((c: number[]) => at.clone().addScaledVector(side, c[0]).addScaledVector(up, c[1]));
    const top = at.clone().addScaledVector(out, deep), low = at.clone().addScaledVector(out, -deep * 0.5);
    for (const peak of [top, low]) {
        for (let i = 0; i < 4; i++) {
            const a = corner[i], b = corner[(i + 1) % 4], tri = peak === top ? [peak, a, b] : [peak, b, a];
            const m = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).normalize();
            for (const q of tri) { s.index.push(s.position.length / 3); s.position.push(q.x, q.y, q.z); s.normal.push(m.x, m.y, m.z); s.uv.push(0, 0); }
        }
    }
    return s;
}
