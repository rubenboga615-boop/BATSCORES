// @ts-nocheck
/**
 * Gives a finished character another build: longer, broader, rounder, stooped. Clothes, hair and clips follow, since all of them hang on the same bones.
 * Every bone gets its own stretch, and each point is moved by the bones that carry it, so the skin stays whole where two stretches meet.
 * Works on what unpack.ts returns, in node and in the browser alike. Call it before the character is painted.
 */
import { AnimationMixer, BufferAttribute, Matrix3, Matrix4, Quaternion, SkinnedMesh, Vector3 } from "three";

/**
 * Everything is 1 for "as she is". Pairs are [length, thickness], threes are [width, height, depth].
 * `bust` 0 to 1 how much of her chest stays, `belly` metres it stands out, `pose` turns bones for good: degrees round x (stoop), y, z (arms away from the body).
 */
export const PLAIN = { size: 1, head: 1, neck: [1, 1], shoulders: 1, chest: [1, 1, 1], waist: [1, 1, 1], hips: [1, 1, 1], upperarm: [1, 1], forearm: [1, 1], hands: 1, thigh: [1, 1], shin: [1, 1], feet: 1, skirt: 1, tail: 1, bust: 1, belly: 0, pose: {} };

const diag = (x, y, z) => new Matrix3().set(x, 0, 0, 0, y, 0, 0, 0, z), even = (k) => diag(k, k, k);
/** Stretched `long` along a way and `thick` across it. */
function along(way, long, thick) {
    const d = way.clone().normalize(), m = [d.x, d.y, d.z], k = long - thick, e = (i, j) => (i === j ? thick : 0) + k * m[i] * m[j];
    return new Matrix3().set(e(0, 0), e(0, 1), e(0, 2), e(1, 0), e(1, 1), e(1, 2), e(2, 0), e(2, 1), e(2, 2));
}
const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hill = (v, at, wide) => Math.exp(-(((v - at) / wide) ** 2));

export function shape(root, clips, wish) {
    const s = { ...PLAIN, ...wish }, meshes = []; root.traverse((o) => { if (o instanceof SkinnedMesh) { meshes.push(o); } });
    const bones = meshes[0].skeleton.bones, id = new Map(bones.map((b, i) => [b.name, i])), bound = meshes[0].skeleton.boneInverses.map((m) => m.clone().invert());
    const was = bound.map((m) => new Vector3().setFromMatrixPosition(m)), spin = bound.map((m) => new Quaternion().setFromRotationMatrix(m)), P = (n) => was[id.get(n)];
    const wayOf = { upperarm: "lowerarm", lowerarm: "hand", thigh: "calf", calf: "foot" }, pair = { upperarm: s.upperarm, lowerarm: s.forearm, thigh: s.thigh, calf: s.shin };

    /* ---------- what each bone does to what it carries ---------- */
    // The skirt has to clear thicker thighs as well as broader hips.
    const hipX = Math.abs(P("thigh_l").x), sweep = (s.thigh[0] === 1 && s.thigh[1] === 1) ? 1 : Math.max(1.08, s.thigh[0] ** 1.75), room = sweep * (hipX * s.hips[0] + 0.068 * s.thigh[1]) / (hipX + 0.068), deep = sweep * Math.max(s.hips[2], 0.5 * (s.hips[2] + s.thigh[1])); // longer legs also sweep further out
    const by = bones.map((b) => {
        const n = b.name, stem = n.replace(/_[lr]$/, ""), tag = n.slice(-2);
        if (n === "pelvis") { return diag(...s.hips); }
        if (n === "spine_01") { return diag(...s.waist); }
        if (n === "spine_02") { return diag(...s.waist.map((v, i) => (v + s.chest[i]) / 2)); }
        if (n === "spine_03") { return diag(...s.chest); }
        if (n === "neck_01") { return diag(s.neck[1], s.neck[0], s.neck[1]); }
        if (stem === "clavicle") { return diag(s.chest[0] * s.shoulders, s.chest[1], s.chest[2]); }
        if (wayOf[stem]) { return along(P(wayOf[stem] + tag).clone().sub(P(n)), ...pair[stem]); }
        if (/^(hand|index|middle|ring|pinky|thumb)_/.test(n)) { return even(s.hands); }
        if (/^(foot|ball)/.test(n)) { return even(s.feet); }
        if (/^knee_/.test(n)) { return along(new Vector3(0, 1, 0), (s.thigh[0] + s.shin[0]) / 2, (s.thigh[1] + s.shin[1]) / 2); }
        if (/^sleeve_/.test(n)) { const t = n.slice(6, 8); return along(P("hand" + t).clone().sub(P("lowerarm" + t)), ...s.forearm); }
        if (/^(bow|cord)/.test(n)) { return diag(...s.waist); }
        if (/^skirt/.test(n)) { return diag(Math.max(room, s.hips[0]), s.skirt * s.thigh[0], deep); }
        if (/^tail/.test(n)) { return even(s.tail); }
        return even(1);
    });

    /* ---------- where the joints come to lie ---------- */
    const now = bones.map(() => null), place = (i) => {
        if (now[i]) { return now[i]; }
        const up = id.get(bones[i].parent?.name); if (up === undefined) { return now[i] = was[i].clone(); }
        return now[i] = place(up).clone().add(was[i].clone().sub(was[up]).applyMatrix3(by[up]));
    }; bones.forEach((_, i) => place(i));

    /* ---------- the skin ---------- */
    const trunk = new Set(bones.flatMap((b, i) => /^(pelvis|spine_0|skirt|bow|cord)/.test(b.name) ? [i] : [])), p = new Vector3(), n = new Vector3(), q = new Vector3(), sum = new Vector3(), M = new Matrix3(), move = new Vector3();
    const swell = (at, out) => {
        out.set(0, 0, 0);
        if (s.belly) { const x = at.x, z = at.z - 0.03, r = Math.hypot(x, z) || 1, front = 0.45 + 0.55 * step(-0.6, 0.9, z / r), k = s.belly * hill(at.y, 1.055, 0.115) * front * step(0.01, 0.05, r); out.x += x / r * k; out.z += z / r * k; }
        if (s.bust !== 1) { out.z -= (1 - s.bust) * 0.034 * hill(at.y, 1.262, 0.050) * hill(Math.abs(at.x), 0.045, 0.055) * step(0.045, 0.100, at.z); }
        return out;
    }, a = new Vector3(), b = new Vector3(), J = new Matrix3();
    let low = Infinity;
    const done = new Set();
    for (const m of meshes) {
        const g = m.geometry; if (done.has(g)) { continue; } done.add(g);
        const X = g.getAttribute("position"), N = g.getAttribute("normal"), I = g.getAttribute("skinIndex"), W = g.getAttribute("skinWeight"), pos = new Float32Array(X.count * 3), nor = new Float32Array(X.count * 3);
        for (let i = 0; i < X.count; i++) {
            p.fromBufferAttribute(X, i); n.fromBufferAttribute(N, i);
            let body = 0; for (let k = 0; k < 4; k++) { if (trunk.has(I.getComponent(i, k))) { body += W.getComponent(i, k); } }
            if (body > 0.01 && (s.belly || s.bust !== 1)) {
                const E = 0.002, e = J.elements; for (let c = 0; c < 3; c++) { a.copy(p).setComponent(c, p.getComponent(c) + E); swell(a, b); a.setComponent(c, p.getComponent(c) - E); swell(a, q); for (let r = 0; r < 3; r++) { e[c * 3 + r] = (r === c ? 1 : 0) + body * (b.getComponent(r) - q.getComponent(r)) / (2 * E); } }
                n.applyMatrix3(J.invert().transpose()).normalize(); p.addScaledVector(swell(p, move), body);
            }
            sum.set(0, 0, 0); M.elements.fill(0); let all = 0;
            for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k), j = I.getComponent(i, k); if (w > 0) { all += w; sum.addScaledVector(q.copy(p).sub(was[j]).applyMatrix3(by[j]).add(now[j]), w); for (let c = 0; c < 9; c++) { M.elements[c] += w * by[j].elements[c]; } } }
            sum.multiplyScalar(1 / all); sum.toArray(pos, i * 3); n.applyMatrix3(M.invert().transpose()).normalize().toArray(nor, i * 3); if (sum.y < low) { low = sum.y; }
        }
        g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.boundingSphere = null; g.boundingBox = null;
    }
    // She stands on the ground again, at her new size.
    const size = s.size; for (const g of done) { const v = g.getAttribute("position").array; for (let i = 0; i < v.length; i += 3) { v[i] *= size; v[i + 1] = (v[i + 1] - low) * size; v[i + 2] *= size; } }
    now.forEach((v, i) => { if (bones[i].name !== "root") { v.y -= low; } v.multiplyScalar(size); });

    /* ---------- the bones ---------- */
    const one = new Vector3(1, 1, 1), old = new Map(), fresh = new Map(), still = new Map();
    const inverse = bones.map((_, i) => new Matrix4().compose(now[i], spin[i], one).invert());
    for (const m of meshes) { m.skeleton.boneInverses = inverse.map((x) => x.clone()); }
    bones.forEach((bone, i) => {
        const up = id.get(bone.parent?.name); if (up === undefined) { return; }
        old.set(bone.name, was[i].clone().sub(was[up]).applyQuaternion(spin[up].clone().invert()));
        bone.position.copy(now[i]).sub(now[up]).applyQuaternion(spin[up].clone().invert()); fresh.set(bone.name, bone.position.clone());
        const t = s.pose[bone.name]; if (t) { const w = new Quaternion(); ["x", "y", "z"].forEach((axis, k) => { w.multiply(new Quaternion().setFromAxisAngle(new Vector3(axis === "x", axis === "y", axis === "z").multiplyScalar(1), t[k] * Math.PI / 180)); }); still.set(bone.name, spin[i].clone().invert().multiply(w).multiply(spin[i])); bone.quaternion.multiply(still.get(bone.name)); }
    });
    const head = bones[id.get("Head")]; head.scale.multiplyScalar(s.head);

    /* ---------- the clips ---------- */
    const leg = (i) => i[0], reach = size * (leg(s.thigh) * 0.393 + leg(s.shin) * 0.392) / 0.785, r = new Vector3(), f = new Vector3(), v = new Quaternion();
    for (const c of clips) {
        for (const t of c.tracks) {
            const [who, what] = t.name.split(".");
            if (what === "position" && fresh.has(who)) {
                r.copy(old.get(who)); f.copy(fresh.get(who)); const k = who === "pelvis" ? reach : /^skirt/.test(who) ? size * (room + deep) / 2 : size * s.thigh[1], out = Float32Array.from(t.values);
                for (let i = 0; i < out.length; i += 3) { out[i] = f.x + (out[i] - r.x) * k; out[i + 1] = f.y + (out[i + 1] - r.y) * k; out[i + 2] = f.z + (out[i + 2] - r.z) * k; } t.values = out;
            }
            if (what === "quaternion" && still.has(who)) { const out = Float32Array.from(t.values), turn = still.get(who); for (let i = 0; i < out.length; i += 4) { v.fromArray(out, i).multiply(turn).toArray(out, i); } t.values = out; }
        }
        // A longer leg takes longer over the same swing: the clip slows down as a taller body does.
        c.userData = { ...c.userData, reach };
    }
    root.updateMatrixWorld(true);
    return { now: new Map(bones.map((x, i) => [x.name, now[i]])), reach };
}

/**
 * How high the lowest sole is at every key of the pelvis, clip by clip. Measured before and after a change of build, it tells how much the pelvis has to
 * rise or sink so that feet of any size meet the ground: `ground(root, clips, before, reach)` does it.
 */
export function soles(root, clips) {
    const mixer = new AnimationMixer(root), list = [], v = new Vector3(), out = new Map(), I = /^(foot|ball)/; let all;
    root.traverse((o) => { if (o instanceof SkinnedMesh) { const J = o.geometry.getAttribute("skinIndex"), P = o.geometry.getAttribute("position"), bones = o.skeleton.bones, mine = []; for (let i = 0; i < P.count; i++) { if (I.test(bones[J.getX(i)].name)) { mine.push(i); } } mine.sort((a, b) => P.getY(a) - P.getY(b)); const some = mine.slice(0, Math.ceil(mine.length * 0.4)), by = Math.ceil(some.length / 700); if (some.length) { list.push([o, some.filter((_, k) => k % by === 0)]); } } });
    root.traverse((o) => { if (o.isBone && /^(root|pelvis|thigh|calf|foot|ball)/.test(o.name)) { (all ??= []).push(o); } });
    for (const c of clips) {
        const t = c.tracks.find((x) => x.name === "pelvis.position"); if (!t) { continue; } mixer.stopAllAction(); mixer.clipAction(c).play();
        out.set(c.name, Array.from(t.times, (at) => { mixer.setTime(Math.min(at, c.duration - 1e-4)); root.updateMatrixWorld(true); let low = Infinity; for (const [m, some] of list) { m.skeleton.update(); for (const i of some) { low = Math.min(low, m.getVertexPosition(i, v).y); } } return low; }));
    }
    mixer.stopAllAction(); mixer.uncacheRoot(root); return out;
}
export function ground(root, clips, before, reach) {
    const after = soles(root, clips);
    // The pelvis hangs in `root`, whose z points up.
    for (const c of clips) { const t = c.tracks.find((x) => x.name === "pelvis.position"), a = before.get(c.name), b = after.get(c.name); if (t && a && b) { t.values = Float32Array.from(t.values, (v, i) => i % 3 === 2 ? v + a[(i - 2) / 3] * reach - b[(i - 2) / 3] : v); } }
}

/* ---------- things added to a finished character ---------- */

/** A horn, a tusk, a spike of hair: a round tapering thing along points, in the character's own bound place. */
export function horn(points, width, sides = 10, flat = 1, rings = 14) {
    const out = { position: [], normal: [], index: [] }, at = (t) => { const x = Math.min(0.9999, Math.max(0, t)) * (points.length - 1), i = Math.floor(x), f = x - i, g = (k) => points[Math.max(0, Math.min(points.length - 1, k))]; return [0, 1, 2].map((c) => { const [A, B, C, D] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]]; return B + 0.5 * f * (C - A + f * (2 * A - 5 * B + 4 * C - D + f * (3 * (B - C) + D - A))); }); };
    const way = new Vector3(), side = new Vector3(1, 0.2, 0.1), over = new Vector3();
    for (let i = 0; i <= rings; i++) {
        const t = i / rings, c = new Vector3(...at(t)); way.set(...at(Math.min(1, t + 0.02))).sub(new Vector3(...at(Math.max(0, t - 0.02)))).normalize(); side.addScaledVector(way, -side.dot(way)).normalize(); over.crossVectors(way, side);
        const w = Math.max(0.0004, typeof width === "function" ? width(t) : width * (1 - t ** 1.6));
        for (let k = 0; k <= sides; k++) { const x = k / sides * Math.PI * 2, u = Math.cos(x), v = Math.sin(x), m = side.clone().multiplyScalar(u).addScaledVector(over, v / flat).normalize(); out.position.push(c.x + (side.x * u + over.x * v * flat) * w, c.y + (side.y * u + over.y * v * flat) * w, c.z + (side.z * u + over.z * v * flat) * w); out.normal.push(m.x, m.y, m.z); if (i < rings && k < sides) { const z = i * (sides + 1) + k; out.index.push(z, z + 1, z + sides + 1, z + 1, z + sides + 2, z + sides + 1); } }
    }
    return out;
}
export const mirror = (s) => ({ position: s.position.map((v, i) => i % 3 ? v : -v), normal: s.normal.map((v, i) => i % 3 ? v : -v), index: s.index.map((_, i) => s.index[i - i % 3 + [0, 2, 1][i % 3]]) });

/** Hangs shapes on a mesh. Each: { stamp, color: [r, g, b] linear, kind: 0 skin, 1 cloth, 2 gear, 3 hair, bone } `colors` one for each point instead, or `carry(x, y, z, which)` giving [bone, share] pairs. */
export function add(mesh, list) {
    const g = mesh.geometry, id = new Map(mesh.skeleton.bones.map((b, i) => [b.name, i])), sets = { position: 3, normal: 3, uv: 2, color: 4, skinIndex: 4, skinWeight: 4 }, data = {};
    for (const [k, size] of Object.entries(sets)) { const A = g.getAttribute(k), o = data[k] = []; if (A) { for (let i = 0; i < A.count; i++) { for (let c = 0; c < size; c++) { o.push(A.getComponent(i, c)); } } } }
    const index = g.index ? Array.from(g.index.array) : [];
    for (const { stamp, color, colors, kind = 1, open = 0.5, bone, carry } of list) {
        const base = data.position.length / 3, n = stamp.position.length / 3;
        for (const v of stamp.position) { data.position.push(v); } for (const v of stamp.normal) { data.normal.push(v); } for (const i of stamp.index) { index.push(base + i); }
        for (let i = 0; i < n; i++) {
            const at = stamp.position.slice(i * 3, i * 3 + 3), c = colors ? colors[i] : typeof color === "function" ? color(...at) : color, w = (carry ? carry(...at, i) : [[bone, 1]]).slice(0, 4); while (w.length < 4) { w.push([w[0][0], 0]); }
            data.uv.push(-1, -1); data.color.push(...c, (kind + (typeof open === "function" ? open(...at) : open)) / 4); data.skinIndex.push(...w.map((x) => id.get(x[0]))); data.skinWeight.push(...w.map((x) => x[1]));
        }
    }
    for (const [k, size] of Object.entries(sets)) { g.setAttribute(k, new BufferAttribute(k === "skinIndex" ? Uint16Array.from(data[k]) : Float32Array.from(data[k]), size)); }
    g.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
}
/** Takes out the triangles a test picks, by their first corner: test(sheet, colour, place). `sheet` is -1 on plain spots (see paint/coat.ts for the others). */
export function drop(mesh, test) {
    const g = mesh.geometry, U = g.getAttribute("uv"), C = g.getAttribute("color"), P = g.getAttribute("position"), I = g.index.array, keep = [];
    for (let t = 0; t < I.length; t += 3) { const i = I[t], u = U.getX(i); if (!test(u < 0 ? -1 : Math.floor(u / 10), [C.getX(i), C.getY(i), C.getZ(i)], [P.getX(i), P.getY(i), P.getZ(i)])) { keep.push(i, I[t + 1], I[t + 2]); } }
    g.setIndex(new BufferAttribute(Uint32Array.from(keep), 1));
}
/** Blows cloth up along its normals by `far(x, y, z)` metres. */
export function puff(mesh, far) { const g = mesh.geometry, P = g.getAttribute("position"), N = g.getAttribute("normal"), v = new Vector3(), n = new Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const d = far(v.x, v.y, v.z, i); if (d) { v.addScaledVector(n.fromBufferAttribute(N, i).normalize(), d); P.setXYZ(i, v.x, v.y, v.z); } } }
