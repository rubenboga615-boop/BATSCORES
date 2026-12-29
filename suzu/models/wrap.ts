import { Matrix4, Vector3 } from "three";
import { task } from "clay";
import * as s from "clay/modeling";
import { Field, Surface, grid } from "./form";
import { quick } from "./kit";
import { Stamp, mix, stamp } from "./sculpt";

/**
 * Hard things are designed lying flat, with `clay/modeling`: x along, y across, z the height above what they lie on. These tools lift such a part out of the
 * modeller and bend it round her.
 */

/** A column of measured numbers with the unevenness of measuring by eye ironed out over `soft` metres, or the light would show it as wavy edges. */
export function even(rows: number[][], column: number, soft: number): (x: number) => number {
    const raw = quick(rows, column), lo = rows[0][0], hi = rows[rows.length - 1][0], out: number[][] = [];
    for (let i = 0; i <= 160; i++) {
        const x = mix(lo, hi, i / 160);
        let sum = 0, all = 0;
        // Fades out toward both ends, which stay where they are.
        const w = Math.min(soft, (x - lo) / 2.5, (hi - x) / 2.5);
        for (let k = -8; k <= 8; k++) { const g = Math.exp(-k * k / 14); sum += g * raw(x + k * w * 0.35); all += g; }
        out.push([x, sum / all]);
    }
    return quick(out, 1);
}

/** A place on a surface and the way out of it. */
export type Spot = { at: Vector3; out: Vector3 };
export type Skin = (x: number, y: number) => Spot;

/** The triangles of a part, in the axes it was designed in. */
export function flat(part: s.Part): Stamp {
    const m = stamp(part);
    for (const list of [m.position, m.normal]) { for (let i = 0; i < list.length; i += 3) { const y = list[i + 1]; list[i + 1] = -list[i + 2]; list[i + 2] = y; } }
    return m;
}

/** A plate from one height to another, its upper edge cut off aslant. An outline with round corners needs them wider than the bevel. */
export function slab(name: string, outline: s.Profile, from: number, to: number, bevel = 0): Stamp {
    const part = s.at(s.extrude(name, outline, to - from), { z: from });
    if (bevel > 0) { s.chamfer(part, bevel, "top"); }
    return flat(part);
}

/** Cuts the triangles along lines `step` apart, so that a long part can bend. */
export function sliced(m: Stamp, axis: number, step: number): Stamp {
    const out: Stamp = { position: [], normal: [], uv: [], index: [] }, seen = new Map<string, number>();
    const put = (c: number[]): number => {
        const key = c.map((v: number) => String(Math.round(v * 1e5))).join();
        let k = seen.get(key);
        if (k === undefined) {
            k = out.position.length / 3;
            seen.set(key, k);
            out.position.push(c[0], c[1], c[2]); out.normal.push(c[3], c[4], c[5]); out.uv.push(c[6], c[7]);
        }
        return k;
    };
    const corner = (i: number): number[] => [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2], m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]];
    /** The part of a shape on one side of a line. */
    const clip = (shape: number[][], at: number, side: number): number[][] => {
        const kept: number[][] = [];
        for (let i = 0; i < shape.length; i++) {
            const a = shape[i], b = shape[(i + 1) % shape.length], da = (a[axis] - at) * side, db = (b[axis] - at) * side;
            if (da >= -1e-9) { kept.push(a); }
            if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) { const f = da / (da - db); kept.push(a.map((v: number, k: number) => v + (b[k] - v) * f)); }
        }
        return kept;
    };
    for (let t = 0; t < m.index.length; t += 3) {
        const tri = [corner(m.index[t]), corner(m.index[t + 1]), corner(m.index[t + 2])];
        const lo = Math.min(tri[0][axis], tri[1][axis], tri[2][axis]), hi = Math.max(tri[0][axis], tri[1][axis], tri[2][axis]);
        for (let k = Math.floor(lo / step + 1e-6); k * step < hi - 1e-7 || k * step <= lo; k++) {
            const piece = clip(clip(tri, k * step, 1), (k + 1) * step, -1);
            if (piece.length < 3) { continue; }
            const ids = piece.map((c: number[]) => put(c));
            for (let i = 1; i + 1 < ids.length; i++) { if (ids[0] !== ids[i] && ids[i] !== ids[i + 1] && ids[0] !== ids[i + 1]) { out.index.push(ids[0], ids[i], ids[i + 1]); } }
        }
    }
    return out;
}

/** Lays a flat part on a surface. */
export function laidOn(m: Stamp, skin: Skin): Stamp {
    const out: Stamp = { position: [], normal: [], uv: m.uv.slice(), index: m.index.slice() }, known = new Map<string, Vector3[]>(), E = 0.0008;
    let turned = false;
    for (let i = 0; i < m.position.length; i += 3) {
        const x = m.position[i], y = m.position[i + 1], h = m.position[i + 2], key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)}`;
        let f = known.get(key);
        if (f === undefined) {
            const c = skin(x, y), along = skin(x + E, y).at.sub(c.at), over = skin(x, y + E).at.sub(c.at);
            along.addScaledVector(c.out, -along.dot(c.out)).normalize();
            turned = new Vector3().crossVectors(along, over).dot(c.out) < 0;
            over.crossVectors(c.out, along).multiplyScalar(turned ? -1 : 1);
            f = [c.at, along, over, c.out];
            known.set(key, f);
        }
        const p = f[0], a = f[1], b = f[2], n = f[3];
        out.position.push(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h);
        const u = m.normal[i], v = m.normal[i + 1], w = m.normal[i + 2];
        out.normal.push(a.x * u + b.x * v + n.x * w, a.y * u + b.y * v + n.y * w, a.z * u + b.z * v + n.z * w);
    }
    if (turned) { for (let t = 0; t < out.index.length; t += 3) { const k = out.index[t + 1]; out.index[t + 1] = out.index[t + 2]; out.index[t + 2] = k; } }
    return out;
}

/** Turns and moves a part. */
export function moved(m: Stamp, by: Matrix4): Stamp {
    const out: Stamp = { position: [], normal: [], uv: m.uv.slice(), index: m.index.slice() }, v = new Vector3();
    for (let i = 0; i < m.position.length; i += 3) {
        v.set(m.position[i], m.position[i + 1], m.position[i + 2]).applyMatrix4(by); out.position.push(v.x, v.y, v.z);
        v.set(m.normal[i], m.normal[i + 1], m.normal[i + 2]).transformDirection(by); out.normal.push(v.x, v.y, v.z);
    }
    return out;
}

/** The same thing for her other side. */
export function mirrored(m: Stamp): Stamp {
    const out: Stamp = { position: m.position.slice(), normal: m.normal.slice(), uv: m.uv.slice(), index: [] };
    for (let i = 0; i < out.position.length; i += 3) { out.position[i] = -out.position[i]; out.normal[i] = -out.normal[i]; }
    for (let t = 0; t < m.index.length; t += 3) { out.index.push(m.index[t], m.index[t + 2], m.index[t + 1]); }
    return out;
}

/** Gives a shape made point by point the true slope of the solid it lies on, so that patches which meet show no line. */
export function sloped(m: Stamp, f: Field, count = m.position.length / 3): Stamp {
    const E = 0.0005;
    for (let i = 0; i < count * 3; i += 3) {
        const x = m.position[i], y = m.position[i + 1], z = m.position[i + 2];
        const u = f(x + E, y, z) - f(x - E, y, z), v = f(x, y + E, z) - f(x, y - E, z), w = f(x, y, z + E) - f(x, y, z - E), l = Math.max(1e-12, Math.hypot(u, v, w));
        m.normal[i] = u / l; m.normal[i + 1] = v / l; m.normal[i + 2] = w / l;
    }
    return m;
}

/** A round cord through points given in her own axes: smoothed, or, with `dense`, straight from each one to the next. */
export function cord(name: string, points: Vector3[], diameter: number, dense = false): Stamp {
    // The modeller's Z is up and its -Y is her front.
    const own = points.map((p: Vector3) => new Vector3(p.x, -p.z, p.y)), path = dense ? new s.Path(own) : s.spline(own);
    if (!(path instanceof s.Path)) { throw new Error("a cord needs a path"); }
    return stamp(s.wire(name, path, { diameter }));
}

/** Breaks every sharp edge of a part with one narrow facet, which catches the light. */
export function eased(part: s.Part, by: number, angle = 30): s.Part {
    s.detail(4, () => { s.soften(part, by, angle); });
    return part;
}

/** `grid` for places that take long to work out: it pauses now and then, as a bake must. */
export async function slowly(nu: number, nv: number, at: Surface): Promise<Stamp> {
    const p: Vector3[] = [];
    for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) { p.push(at(i / nu, j / nv)); }
        if (j % 4 === 3) { await task.wait(); }
    }
    return grid(nu, nv, (u, v) => p[Math.round(v * nv) * (nu + 1) + Math.round(u * nu)]);
}

/** How far it is from a point inside a solid to `out` metres outside it, going the way `way`. */
export function reach(f: Field, from: Vector3, way: Vector3, out = 0, most = 0.20): Vector3 {
    let a = 0, b = most, fa = f(from.x, from.y, from.z) - out, fb = f(from.x + way.x * b, from.y + way.y * b, from.z + way.z * b) - out, t = 0, last = 0;
    // The false position rule, halving the end that stays put.
    for (let i = 0; i < 16; i++) {
        t = (a * fb - b * fa) / (fb - fa);
        const h = f(from.x + way.x * t, from.y + way.y * t, from.z + way.z * t) - out;
        if (Math.abs(h) < 0.00001) { break; }
        if (h < 0) { a = t; fa = h; if (last < 0) { fb /= 2; } last = -1; } else { b = t; fb = h; if (last > 0) { fa /= 2; } last = 1; }
    }
    return from.clone().addScaledVector(way, t);
}
