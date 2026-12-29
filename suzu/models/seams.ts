import { Vector3 } from "three";
import { tube } from "./form";
import { Stamp } from "./sculpt";

/** Tailoring for carved surfaces: cutting them along a line, hemming the cut, and giving them places for drawings. */

/** Cuts a surface along the line where `keep` is 0 and leaves the side where it is positive. `edges` are the cut lines, each a closed loop of points. */
export function cut(s: Stamp, keep: (x: number, y: number, z: number) => number): { left: Stamp; edges: Vector3[][] } {
    const n = s.position.length / 3, value = new Float32Array(n), next = new Map<number, number>(), made = new Map<number, number>();
    const left: Stamp = { position: s.position.slice(), normal: s.normal.slice(), uv: s.uv.slice(), index: [] };
    for (let i = 0; i < n; i++) { value[i] = keep(s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]); }
    /** The point between two corners where the line passes. */
    const between = (i: number, j: number): number => {
        const a = Math.min(i, j), b = Math.max(i, j), key = a * n + b, known = made.get(key);
        if (known !== undefined) { return known; }
        const at = (t: number, k: number, list: number[], size: number): number => list[a * size + k] + (list[b * size + k] - list[a * size + k]) * t;
        let lo = 0, hi = 1, t = 0.5;
        for (let round = 0; round < 12; round++) {
            t = (lo + hi) / 2;
            if ((keep(at(t, 0, s.position, 3), at(t, 1, s.position, 3), at(t, 2, s.position, 3)) > 0) === (value[a] > 0)) { lo = t; } else { hi = t; }
        }
        const id = left.position.length / 3;
        for (let k = 0; k < 3; k++) { left.position.push(at(t, k, s.position, 3)); left.normal.push(at(t, k, s.normal, 3)); }
        left.uv.push(at(t, 0, s.uv, 2), at(t, 1, s.uv, 2));
        made.set(key, id);
        return id;
    };
    for (let t = 0; t < s.index.length; t += 3) {
        const inside = [0, 1, 2].filter((k: number) => value[s.index[t + k]] > 0);
        if (inside.length === 0) { continue; }
        if (inside.length === 3) { left.index.push(s.index[t], s.index[t + 1], s.index[t + 2]); continue; }
        // `a` is the corner that is alone on its side.
        const alone = inside.length === 1 ? inside[0] : [0, 1, 2].filter((k: number) => !inside.includes(k))[0];
        const a = s.index[t + alone], b = s.index[t + (alone + 1) % 3], c = s.index[t + (alone + 2) % 3], ab = between(a, b), ac = between(a, c);
        if (inside.length === 1) { left.index.push(a, ab, ac); next.set(ab, ac); } else { left.index.push(ab, b, c, ab, c, ac); next.set(ac, ab); }
    }
    const edges: Vector3[][] = [], done = new Set<number>();
    next.forEach((_to: number, from: number): void => {
        if (done.has(from)) { return; }
        const loop: Vector3[] = [];
        let at: number | undefined = from;
        while (at !== undefined && !done.has(at)) { done.add(at); loop.push(new Vector3().fromArray(left.position, at * 3)); at = next.get(at); }
        if (loop.length > 8) { edges.push(loop); }
    });
    return { left, edges };
}

/** Even steps of about `step` metres along a closed loop, its small corners smoothed away. */
function even(loop: Vector3[], step: number): Vector3[] {
    const n = loop.length, at = [0];
    for (let i = 0; i < n; i++) { at.push(at[i] + loop[i].distanceTo(loop[(i + 1) % n])); }
    const count = Math.max(8, Math.round(at[n] / step)), out: Vector3[] = [];
    let k = 0;
    for (let i = 0; i < count; i++) {
        const s = at[n] * i / count;
        while (k + 1 < n && at[k + 1] < s) { k += 1; }
        out.push(loop[k].clone().lerp(loop[(k + 1) % n], (s - at[k]) / Math.max(1e-9, at[k + 1] - at[k])));
    }
    // One step in and one back out, so that the loop does not shrink off the corners it runs round.
    for (const pull of [0.50, -0.53, 0.50, -0.53]) {
        const was = out.map((p: Vector3) => p.clone());
        for (let i = 0; i < count; i++) { out[i].multiplyScalar(1 - pull).addScaledVector(was[(i + 1) % count], pull / 2).addScaledVector(was[(i + count - 1) % count], pull / 2); }
    }
    return out;
}

/** A round hem along a cut edge. */
export function hem(loop: Vector3[], radius: number, step = 0.006, sides = 6): Stamp {
    const points = even(loop, step);
    return tube(points, points.length, sides, () => radius, true);
}

/**
 * Sheets for drawing on a surface. Each triangle goes to the sheet `pick` names for the way it faces and its middle, a whole number, and `place` gives where a point lies on its sheet, in metres.
 * The shader finds the sheet and the place again as `u` = sheet + place and `v`. Corners shared by two sheets are doubled.
 */
export function sheets(s: Stamp, pick: (n: Vector3, middle: Vector3) => number, place: (x: number, y: number, z: number) => number[]): Stamp {
    const out: Stamp = { position: [], normal: [], uv: [], index: [] }, made = new Map<number, number>(), m = new Vector3(), c = new Vector3(), count = s.position.length / 3;
    for (let t = 0; t < s.index.length; t += 3) {
        m.set(0, 0, 0); c.set(0, 0, 0);
        for (let k = 0; k < 3; k++) { const i = s.index[t + k] * 3; m.x += s.normal[i]; m.y += s.normal[i + 1]; m.z += s.normal[i + 2]; c.x += s.position[i] / 3; c.y += s.position[i + 1] / 3; c.z += s.position[i + 2] / 3; }
        const sheet = pick(m.normalize(), c);
        for (let k = 0; k < 3; k++) {
            const i = s.index[t + k], key = sheet * count + i;
            let id = made.get(key);
            if (id === undefined) {
                id = out.position.length / 3;
                made.set(key, id);
                const x = s.position[i * 3], y = s.position[i * 3 + 1], z = s.position[i * 3 + 2], [a, b] = place(x, y, z);
                out.position.push(x, y, z); out.normal.push(s.normal[i * 3], s.normal[i * 3 + 1], s.normal[i * 3 + 2]); out.uv.push(sheet + a, b);
            }
            out.index.push(id);
        }
    }
    return out;
}
