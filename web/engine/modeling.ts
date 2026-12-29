/** Stand-in for "clay/modeling" on manifold-3d. Z is up while modelling; `mesh` holds the part in the world's axes (Y up). Metres. */
// @ts-nocheck
import Module from "manifold-3d";
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Mesh, Vector2, Vector3 } from "three";
const wasm = await Module(); wasm.setup();
const { Manifold, CrossSection } = wasm;
// Manifold welds at a tolerance; model in millimetres.
const K = 1000;
let seg = 0;
const round = (r) => seg > 0 ? Math.max(8, seg * 4) : Math.max(16, Math.min(40, Math.round(r * 4000)));
export function units() {}
export function detail(n, go) { const old = seg; seg = n; if (go) { go(); seg = old; } }
export class Profile { constructor(cs) { this.cs = cs; } }
export class Path { constructor(points, closed = false) { this.points = points; this.closed = closed; } }
export class Part {
    constructor(name, solid, crease = 35) { this.name = name; this.solid = solid; this.crease = crease; }
    get mesh() { return meshOf(this.solid, this.crease); }
}
function meshOf(solid, crease) {
    const m = solid.getMesh(), n = m.triVerts.length / 3, np = m.numProp, P = [], fn = [], at = new Map();
    for (let i = 0; i < m.vertProperties.length; i += np) { P.push(new Vector3(m.vertProperties[i] / K, m.vertProperties[i + 2] / K, -m.vertProperties[i + 1] / K)); }
    const key = (v) => v; // Manifold shares its vertices
    for (let t = 0; t < n; t++) {
        const [a, b, c] = [0, 1, 2].map((k) => m.triVerts[t * 3 + k]), f = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a]));
        fn.push(f); for (const v of [a, b, c]) { const k = key(v); if (!at.has(k)) { at.set(k, []); } at.get(k).push(t); }
    }
    const unit = fn.map((f) => f.clone().normalize()), limit = Math.cos(crease * Math.PI / 180), pos = [], nor = [], uv = [];
    for (let t = 0; t < n; t++) { for (let k = 0; k < 3; k++) {
        const v = m.triVerts[t * 3 + k], s = new Vector3();
        for (const o of at.get(v)) { if (unit[o].dot(unit[t]) >= limit) { s.add(fn[o]); } }
        s.normalize(); if (s.lengthSq() < 0.5) { s.copy(unit[t]); }
        pos.push(P[v].x, P[v].y, P[v].z); nor.push(s.x, s.y, s.z); uv.push(0, 0);
    } }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    return new Mesh(g);
}
const pair = (p) => [(p.x ?? p[0]) * K, (p.y ?? p[1]) * K];
/* profiles */
export function poly(points, r = 0) {
    // Clipper drops an outline that runs the other way round, so its turn is worked out here.
    const p = points.map(pair); let turn = 0; p.forEach((q, i) => { const n = p[(i + 1) % p.length]; turn += q[0] * n[1] - n[0] * q[1]; });
    let c = new CrossSection([turn < 0 ? p.reverse() : p], "NonZero"); if (r > 0) { c = c.offset(-r * K, "Miter", 4).offset(r * K, "Round", 2, 24); } return new Profile(c);
}
export function rect(w, h, r = 0) { r = Math.min(r, w / 2.01, h / 2.01); return new Profile(r > 0 ? CrossSection.square([(w - 2 * r) * K, (h - 2 * r) * K], true).offset(r * K, "Round", 2, 24) : CrossSection.square([w * K, h * K], true)); }
export function circle(d) { return new Profile(CrossSection.circle(d / 2 * K, round(d))); }
export function ellipse(a, b) { return new Profile(CrossSection.circle(1, 28).scale([a / 2 * K, b / 2 * K])); }
export function atProfile(p, o) { let c = p.cs; if (o.r) { c = c.rotate(o.r); } return new Profile(c.translate([(o.x ?? 0) * K, (o.y ?? 0) * K])); }
export function offset(p, d) { return new Profile(p.cs.offset(d * K, "Miter", 2)); }
export function addProfiles(...p) { return new Profile(CrossSection.union(p.map((q) => q.cs))); }
export function subtractProfiles(a, ...b) { let c = a.cs; for (const q of b) { c = c.subtract(q.cs); } return new Profile(c); }
/* solids */
export function extrude(name, p, h, o = {}) { const part = new Part(name, p.cs.extrude(h * K, 0, 0, [1, 1], !!o.both)); part.made = { cs: p.cs, h, base: o.both ? -h / 2 : 0, top: 0, low: 0 }; return part; }
function layered(m) {
    const N = 3, out = []; const slab = (inset, a, b) => { const c = inset > 0 ? m.cs.offset(-inset * K, "Miter", 2) : m.cs; if (c.area() > 0 && b > a) { out.push(c.extrude((b - a) * K).translate([0, 0, a * K])); } };
    slab(0, m.base + m.low, m.base + m.h - m.top);
    for (let i = 0; i < N; i++) { const q = (i + 0.5) / N; if (m.top > 0) { slab(q * m.top, m.base + m.h - m.top - 1e-6, m.base + m.h - m.top + (i + 1 === N ? 1 : (1 - 0) * (i + 1) / N) * m.top); } if (m.low > 0) { slab(q * m.low, m.base + m.low - (i + 1) / N * m.low, m.base + m.low + 1e-6); } }
    return Manifold.union(out);
}
export function chamfer(part, d, where = "all") { if (part.made) { if (where !== "bottom") { part.made.top = d; } if (where !== "top") { part.made.low = d; } part.solid = layered(part.made); } return part; }
export function chamferEdges(part, d, list) { for (const w of list) { chamfer(part, d, w); } return part; }
export function box(name, w, d, h) { const p = new Part(name, Manifold.cube([w * K, d * K, h * K], true).translate([0, 0, h / 2 * K])); p.box = [w, d, h]; return p; }
export function fillet(part, r) {
    if (part.box) { const [w, d, h] = part.box; r = Math.min(r, w / 2.05, d / 2.05, h / 2.05); const ball = Manifold.sphere(r * K, 12), all = []; for (const x of [-1, 1]) { for (const y of [-1, 1]) { for (const z of [0, 1]) { all.push(ball.translate([x * (w / 2 - r) * K, y * (d / 2 - r) * K, (z ? h - r : r) * K])); } } } part.solid = Manifold.hull(all); part.crease = 60; }
    return part;
}
export function soften(part) { part.crease = 50; return part; }
export function cylinder(name, d, h) { const p = extrude(name, circle(d), h); return p; }
export function tube(name, outer, inner, h) { return extrude(name, subtractProfiles(circle(outer), circle(inner)), h); }
export function sphere(name, d, n = 32) { return new Part(name, Manifold.sphere(d / 2 * K, n), 60); }
export function torus(name, ring, thick) { return new Part(name, CrossSection.circle(thick / 2 * K, 12).translate([ring / 2 * K, 0]).revolve(28), 80); }
export function revolve(name, points) { return new Part(name, poly(points).cs.revolve(28)); }
export function hull(name, points) { return new Part(name, Manifold.hull(points.map((p) => [p.x * K, p.y * K, p.z * K])), 20); }
export function at(part, o) { delete part.made; delete part.box; part.solid = part.solid.rotate([o.rx ?? 0, o.ry ?? 0, o.rz ?? 0]).translate([(o.x ?? 0) * K, (o.y ?? 0) * K, (o.z ?? 0) * K]); return part; }
export function cut(part, ...by) { for (const b of by) { part.solid = part.solid.subtract(b.solid); } return part; }
export function intersect(a, b) { a.solid = a.solid.intersect(b.solid); delete a.made; return a; }
export function shade(part, angle) { part.crease = angle; return part; }
export function remove() {}
/* paths */
export function spline(points, closed = false) {
    const c = new CatmullRomCurve3(points.map((p) => new Vector3(p.x, p.y, p.z ?? 0)), closed, "centripetal"), n = points.length * 8, out = c.getPoints(n);
    if (closed) { out.pop(); return new Profile(poly(out.map((p) => new Vector2(p.x, p.y))).cs); }
    return new Path(out);
}
export function sweep(name, p, path, o = {}) {
    const ring = p.cs.toPolygons()[0], pts = path.points, n = pts.length, m = ring.length, closed = path.closed, V = [], T = [], side = new Vector3(0.31, 0.94, 0.12), along = new Vector3(), over = new Vector3();
    for (let i = 0; i < n; i++) {
        along.copy(pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]).sub(pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)]).normalize();
        side.addScaledVector(along, -side.dot(along)).normalize(); over.crossVectors(along, side);
        const s = 1 + ((o.scale ?? 1) - 1) * i / (n - 1);
        for (const [a, b] of ring) { V.push(pts[i].x * K + (side.x * a + over.x * b) * s, pts[i].y * K + (side.y * a + over.y * b) * s, pts[i].z * K + (side.z * a + over.z * b) * s); }
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) { for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = ((i + 1) % n) * m + j, d = ((i + 1) % n) * m + (j + 1) % m; T.push(a, b, d, a, d, c); } }
    if (!closed) { for (let j = 1; j + 1 < m; j++) { T.push(0, j + 1, j); const e = (n - 1) * m; T.push(e, e + j, e + j + 1); } }
    // Only drawn, never cut: a raw mesh will do.
    const raw = { getMesh: () => ({ vertProperties: V, numProp: 3, triVerts: T }) };
    return new Part(name, raw, 60);
}
export function wire(name, path, o) {
    let pts = path.points;
    if (o.fillet) {
        const out = [], n = pts.length;
        pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = a.clone().sub(p).normalize(), v = b.clone().sub(p).normalize(); const q = p.clone().addScaledVector(u, o.fillet), r = p.clone().addScaledVector(v, o.fillet); for (let k = 0; k <= 4; k++) { const t = k / 4; out.push(q.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(r, t * t)); } });
        pts = out;
    }
    return sweep(name, new Profile(CrossSection.circle(o.diameter / 2 * K, 10)), new Path(pts, o.closed ?? path.closed));
}
