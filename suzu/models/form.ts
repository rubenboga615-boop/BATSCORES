import { Vector3 } from "three";
import { task } from "clay";
import { Stamp, smoothstep } from "./sculpt";

/** Shapes made point by point, in the character's own axes (metres, Y up, facing +Z). Each returns triangles ready for `Sculpt.stamp`. */

export type Surface = (u: number, v: number) => Vector3;
const TAU = Math.PI * 2;

/** A smooth curve through points, at `t` from 0 to 1. */
export function curve(points: Vector3[], t: number, closed = false): Vector3 {
    const n = points.length, spans = closed ? n : n - 1, x = Math.max(0, Math.min(0.999999, t)) * spans, i = Math.floor(x), f = x - i;
    const p = (k: number): Vector3 => closed ? points[((k % n) + n) % n] : points[Math.max(0, Math.min(n - 1, k))];
    const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), f2 = f * f, f3 = f2 * f;
    const wa = -0.5 * f3 + f2 - 0.5 * f, wb = 1.5 * f3 - 2.5 * f2 + 1, wc = -1.5 * f3 + 2 * f2 + 0.5 * f, wd = 0.5 * f3 - 0.5 * f2;
    return new Vector3(a.x * wa + b.x * wb + c.x * wc + d.x * wd, a.y * wa + b.y * wb + c.y * wc + d.y * wd, a.z * wa + b.z * wb + c.z * wc + d.z * wd);
}

/** Numbers eased through a table of [where, value] pairs. */
export function table(rows: number[][], x: number, column = 1): number {
    const n = rows.length;
    if (x <= rows[0][0]) { return rows[0][column]; }
    if (x >= rows[n - 1][0]) { return rows[n - 1][column]; }
    let i = 0;
    while (x > rows[i + 1][0]) { i += 1; }
    const slope = (k: number): number => {
        const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
        return (rows[b][column] - rows[a][column]) / Math.max(1e-9, rows[b][0] - rows[a][0]);
    };
    const h = rows[i + 1][0] - rows[i][0], t = (x - rows[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return rows[i][column] * (2 * t3 - 3 * t2 + 1) + slope(i) * h * (t3 - 2 * t2 + t) + rows[i + 1][column] * (3 * t2 - 2 * t3) + slope(i + 1) * h * (t3 - t2);
}

/** A patch of `nu` by `nv` squares. Its front is the side u × v points to. `closed` joins the last column to the first. */
export function grid(nu: number, nv: number, at: Surface, closed = false): Stamp {
    const out: Stamp = { position: [], normal: [], uv: [], index: [] }, w = nu + 1, p: Vector3[] = [];
    for (let j = 0; j <= nv; j++) { for (let i = 0; i <= nu; i++) { p.push(at(closed && i === nu ? 0 : i / nu, j / nv)); } }
    const du = new Vector3(), dv = new Vector3(), n = new Vector3();
    for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
            const k = j * w + i, l = i > 0 ? k - 1 : closed ? k + nu - 1 : k, r = i < nu ? k + 1 : closed ? k - nu + 1 : k;
            du.copy(p[r]).sub(p[l]);
            // Where a row shrinks to a point, its neighbour still knows which way across is.
            if (du.lengthSq() < 1e-12) { const m = j === 0 ? w : -w; du.copy(p[r + m]).sub(p[l + m]); }
            dv.copy(p[j < nv ? k + w : k]).sub(p[j > 0 ? k - w : k]);
            n.crossVectors(du, dv).normalize();
            out.position.push(p[k].x, p[k].y, p[k].z);
            out.normal.push(n.x, n.y, n.z);
            out.uv.push(i / nu, j / nv);
            if (i < nu && j < nv) { out.index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
        }
    }
    return out;
}

export function flip(s: Stamp): Stamp {
    const index: number[] = [];
    for (let i = 0; i < s.index.length; i += 3) { index.push(s.index[i], s.index[i + 2], s.index[i + 1]); }
    return { position: s.position.slice(), normal: s.normal.map((n: number) => -n), uv: s.uv.slice(), index };
}

export function join(parts: Stamp[]): Stamp {
    const out: Stamp = { position: [], normal: [], uv: [], index: [] };
    for (const s of parts) {
        const base = out.position.length / 3;
        for (const x of s.position) { out.position.push(x); }
        for (const x of s.normal) { out.normal.push(x); }
        for (const x of s.uv) { out.uv.push(x); }
        for (const i of s.index) { out.index.push(base + i); }
    }
    return out;
}

/** Cloth with two sides and a closed edge, so it can be outlined: the patch is its front, and it is `thick` deep behind that. */
export function shell(nu: number, nv: number, at: Surface, thick: number, closed = false): Stamp {
    const front = grid(nu, nv, at, closed), back = flip(front), w = nu + 1, rim: Stamp = { position: [], normal: [], uv: [], index: [] };
    for (let i = 0; i < back.position.length; i++) { back.position[i] += back.normal[i] * thick; }
    const edge = (list: number[], inward: number): void => {
        const base = rim.position.length / 3;
        for (const k of list) {
            const o = new Vector3(front.position[k * 3] - front.position[(k + inward) * 3], front.position[k * 3 + 1] - front.position[(k + inward) * 3 + 1], front.position[k * 3 + 2] - front.position[(k + inward) * 3 + 2]).normalize();
            for (const s of [front, back]) {
                rim.position.push(s.position[k * 3], s.position[k * 3 + 1], s.position[k * 3 + 2]);
                rim.normal.push(o.x, o.y, o.z);
                rim.uv.push(s.uv[k * 2], s.uv[k * 2 + 1]);
            }
        }
        for (let i = 0; i + 1 < list.length; i++) { const a = base + i * 2; rim.index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    };
    const top: number[] = [], low: number[] = [], left: number[] = [], right: number[] = [];
    for (let i = nu; i >= 0; i--) { top.push(i); }
    for (let i = 0; i <= nu; i++) { low.push(nv * w + i); }
    edge(top, w);
    edge(low, -w);
    if (!closed) {
        for (let j = 0; j <= nv; j++) { left.push(j * w); }
        for (let j = nv; j >= 0; j--) { right.push(j * w + nu); }
        edge(left, 1);
        edge(right, -1);
    }
    return join([front, back, facing(rim)]);
}

/** Turns every triangle to the side its own points say is outside. */
export function facing(s: Stamp): Stamp {
    const at = (i: number): Vector3 => new Vector3(s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]);
    for (let t = 0; t < s.index.length; t += 3) {
        const i = s.index[t], a = at(i), n = at(s.index[t + 1]).sub(a).cross(at(s.index[t + 2]).sub(a));
        if (n.x * s.normal[i * 3] + n.y * s.normal[i * 3 + 1] + n.z * s.normal[i * 3 + 2] < 0) { const k = s.index[t + 1]; s.index[t + 1] = s.index[t + 2]; s.index[t + 2] = k; }
    }
    return s;
}

/** A tube along a curve. `radius` runs over its length; `flat` squashes it along `face`. Open ends are rounded shut. */
export function tube(points: Vector3[], steps: number, sides: number, radius: (t: number) => number, closed = false, flat = 1, face: Vector3 | null = null): Stamp {
    const line: Vector3[] = [], size: number[] = [], shift: number[] = [];
    if (!closed) { for (const e of [0, 0.5, 0.87]) { line.push(curve(points, 0)); size.push(radius(0) * Math.sqrt(1 - (1 - e) * (1 - e))); shift.push(-(1 - e) * radius(0)); } }
    for (let i = 0; i <= steps; i++) { const t = i / steps; line.push(curve(points, closed && i === steps ? 0 : t, closed)); size.push(radius(t)); shift.push(0); }
    if (!closed) { for (const e of [0.87, 0.5, 0]) { line.push(curve(points, 1)); size.push(radius(1) * Math.sqrt(1 - (1 - e) * (1 - e))); shift.push((1 - e) * radius(1)); } }
    const n = line.length, out: Stamp = { position: [], normal: [], uv: [], index: [] };
    const along = new Vector3(), side = new Vector3(), over = new Vector3();
    const first = closed ? 0 : 3, last = closed ? n - 1 : n - 4;
    side.set(0.31, 0.12, 0.94);
    for (let i = 0; i < n; i++) {
        const k = Math.max(first, Math.min(last, i)), a = closed && k === last ? 1 : Math.min(last, k + 1), b = closed && k === 0 ? last - 1 : Math.max(first, k - 1);
        along.copy(line[a]).sub(line[b]).normalize();
        if (face !== null) { side.copy(face); }
        side.addScaledVector(along, -side.dot(along)).normalize();
        over.crossVectors(along, side);
        for (let s = 0; s <= sides; s++) {
            const q = s / sides * TAU, c = Math.cos(q), d = Math.sin(q), r = size[i];
            out.position.push(line[i].x + (side.x * c * flat + over.x * d) * r + along.x * shift[i], line[i].y + (side.y * c * flat + over.y * d) * r + along.y * shift[i], line[i].z + (side.z * c * flat + over.z * d) * r + along.z * shift[i]);
            const end = shift[i] === 0 ? 0 : shift[i] / Math.max(1e-6, Math.sqrt(shift[i] * shift[i] + r * r)), m = Math.sqrt(1 - end * end), l = Math.sqrt(c * c / (flat * flat) + d * d);
            out.normal.push((side.x * c / flat + over.x * d) / l * m + along.x * end, (side.y * c / flat + over.y * d) / l * m + along.y * end, (side.z * c / flat + over.z * d) / l * m + along.z * end);
            out.uv.push(s / sides, i / (n - 1));
            if (i + 1 < n && s < sides) { const w = i * (sides + 1) + s; out.index.push(w, w + 1, w + sides + 1, w + 1, w + sides + 2, w + sides + 1); }
        }
    }
    return out;
}

/** A lock of hair or a pointed leaf: a lens across, widest where `width` says. `face` is the way its flat side looks at `t`. */
export function lock(points: Vector3[], steps: number, width: (t: number) => number, deep: (t: number) => number, face: (t: number, at: Vector3) => Vector3): Stamp {
    const SIDES = 12, out: Stamp = { position: [], normal: [], uv: [], index: [] }, along = new Vector3(), over = new Vector3(), last = new Vector3();
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, at = curve(points, t);
        along.copy(curve(points, Math.min(1, t + 0.01))).sub(curve(points, Math.max(0, t - 0.01))).normalize();
        const out1 = face(t, at).clone();
        out1.normalize().addScaledVector(along, -out1.dot(along));
        // Where the lock runs almost straight toward or away from its face it keeps the turn it had, or it would twist into a crease.
        if (i > 0) {
            last.addScaledVector(along, -last.dot(along)).normalize();
            const sure = out1.dot(last) <= 0 ? 0 : smoothstep(0.25, 0.70, out1.length());
            out1.normalize().lerp(last, 1 - sure).addScaledVector(along, -out1.dot(along));
        }
        out1.normalize(); last.copy(out1);
        over.crossVectors(along, out1);
        const w = Math.max(0.0002, width(t)) / 2, d = Math.max(0.0002, deep(t)) / 2;
        for (let s = 0; s <= SIDES; s++) {
            const q = s / SIDES * TAU, c = Math.cos(q), n = Math.sin(q), back = n < 0 ? 0.55 : 1;
            out.position.push(at.x + over.x * c * w + out1.x * n * d * back, at.y + over.y * c * w + out1.y * n * d * back, at.z + over.z * c * w + out1.z * n * d * back);
            const l = Math.sqrt(c * c / (w * w) + n * n / (d * d * back * back)), a = c / w / l, b = n / (d * back) / l;
            out.normal.push(over.x * a + out1.x * b, over.y * a + out1.y * b, over.z * a + out1.z * b);
            out.uv.push(s / SIDES, t);
            if (i < steps && s < SIDES) { const k = i * (SIDES + 1) + s; out.index.push(k, k + SIDES + 1, k + 1, k + 1, k + SIDES + 1, k + SIDES + 2); }
        }
    }
    return out;
}

/** Smooth union of two distances, melting over `k` metres. */
export function melt(a: number, b: number, k: number): number {
    const h = Math.max(0, k - Math.abs(a - b)) / k;
    return Math.min(a, b) - h * h * k * 0.25;
}
export function ball(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): number {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, l = Math.sqrt(a * a + b * b + c * c);
    // Divide by the slope, so the distance is true near the surface even when the ball is squashed.
    const g = Math.sqrt(a * a / (rx * rx) + b * b / (ry * ry) + c * c / (rz * rz));
    return g < 1e-9 ? -Math.min(rx, Math.min(ry, rz)) : l * (l - 1) / g;
}

export type Field = (x: number, y: number, z: number) => number;
const E = 0.0006;
export function slope(f: Field, x: number, y: number, z: number, out: Vector3): Vector3 {
    return out.set(f(x + E, y, z) - f(x - E, y, z), f(x, y + E, z) - f(x, y - E, z), f(x, y, z + E) - f(x, y, z - E)).normalize();
}

/** How fast a field grows, and which way. */
function steep(f: Field, x: number, y: number, z: number, out: Vector3): number {
    out.set(f(x + E, y, z) - f(x - E, y, z), f(x, y + E, z) - f(x, y - E, z), f(x, y, z + E) - f(x, y, z - E)).divideScalar(2 * E);
    const l = Math.max(1e-6, out.length());
    out.divideScalar(l);
    return l;
}

/** The skin of a solid given as a distance (negative inside), meshed at `cell` metres. */
export async function carve(f: Field, lo: Vector3, hi: Vector3, cell: number): Promise<Stamp> {
    const nx = Math.ceil((hi.x - lo.x) / cell) + 1, ny = Math.ceil((hi.y - lo.y) / cell) + 1, nz = Math.ceil((hi.z - lo.z) / cell) + 1;
    const d = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), row = nx, slab = nx * ny;
    for (let k = 0; k < nz; k++) {
        for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) { d[k * slab + j * row + i] = f(lo.x + i * cell, lo.y + j * cell, lo.z + k * cell); } }
        if (k % 4 === 3) { await task.wait(); }
    }
    const out: Stamp = { position: [], normal: [], uv: [], index: [] }, n = new Vector3();
    const corner = [0, 1, row, row + 1, slab, slab + 1, slab + row, slab + row + 1];
    const ends = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];
    for (let k = 0; k + 1 < nz; k++) {
        for (let j = 0; j + 1 < ny; j++) {
            for (let i = 0; i + 1 < nx; i++) {
                const c = k * slab + j * row + i;
                let inside = 0;
                for (const o of corner) { if (d[c + o] < 0) { inside += 1; } }
                if (inside === 0 || inside === 8) { continue; }
                let sx = 0, sy = 0, sz = 0, hits = 0;
                for (let e = 0; e < 24; e += 2) {
                    const a = ends[e], b = ends[e + 1], da = d[c + corner[a]], db = d[c + corner[b]];
                    if ((da < 0) === (db < 0)) { continue; }
                    const t = da / (da - db);
                    sx += (a & 1) + ((b & 1) - (a & 1)) * t;
                    sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
                    sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
                    hits += 1;
                }
                let x = lo.x + (i + sx / hits) * cell, y = lo.y + (j + sy / hits) * cell, z = lo.z + (k + sz / hits) * cell;
                // A field may grow faster than the distance, such as under a chin that is given by its cuts at each height. Undivided, points there would jump past the surface and back.
                for (let s = 0; s < 3; s++) { const h = f(x, y, z), m = Math.max(-cell, Math.min(cell, h / Math.max(0.5, steep(f, x, y, z, n)))); x -= n.x * m; y -= n.y * m; z -= n.z * m; }
                slope(f, x, y, z, n);
                id[c] = out.position.length / 3;
                out.position.push(x, y, z);
                out.normal.push(n.x, n.y, n.z);
                out.uv.push(0, 0);
            }
        }
        if (k % 3 === 2) { await task.wait(); }
    }
    const quad = (a: number, b: number, c: number, e: number, turn: boolean): void => {
        if (a < 0 || b < 0 || c < 0 || e < 0) { return; }
        if (turn) { out.index.push(a, c, b, a, e, c); } else { out.index.push(a, b, c, a, c, e); }
    };
    for (let k = 1; k + 1 < nz; k++) {
        for (let j = 1; j + 1 < ny; j++) {
            for (let i = 1; i + 1 < nx; i++) {
                const c = k * slab + j * row + i, s = d[c] < 0;
                if (s !== d[c + 1] < 0) { quad(id[c - row - slab], id[c - slab], id[c], id[c - row], !s); }
                if (s !== d[c + row] < 0) { quad(id[c - 1 - slab], id[c - 1], id[c], id[c - slab], !s); }
                if (s !== d[c + slab] < 0) { quad(id[c - 1 - row], id[c - row], id[c], id[c - 1], !s); }
            }
        }
    }
    return out;
}
