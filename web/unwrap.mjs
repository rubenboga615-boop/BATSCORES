// node unwrap.mjs <in.bin> <out.bin> <keep 0..1>: gives every mesh a second uv, one flat sheet each, and thins it out for a game.
import { readFileSync, writeFileSync } from "fs"; import * as watlas from "watlas"; import { MeshoptSimplifier as simple } from "meshoptimizer";
const [src, out, keep = "1"] = process.argv.slice(2), KIND = { Float32Array, Int16Array, Uint8Array, Uint16Array, Uint32Array };
const file = readFileSync(src), buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
const get = ([k, at, len]) => new KIND[k](buf, 8 + n + at, len), blobs = []; let size = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = size, pad = (4 - b.length % 4) % 4; blobs.push(b, Buffer.alloc(pad)); size += b.length + pad; return [a.constructor.name, at, a.length]; };
await watlas.Initialize(); await simple.ready;
const only = process.env.MESH;
for (const m of head.meshes) {
    if (only && m.name !== only) { continue; }
    const began = Date.now(), P = get(m.position), N3 = get(m.normal), I = get(m.index), count = P.length / 3, normal = Float32Array.from(N3, (v) => v / 32767);
    // Thin it out first: what moves together, looks alike and is painted alike may be merged. Weights and paint count as well as shape.
    let index = Uint32Array.from(I);
    if (+keep < 1) {
        const uv = get(m.uv), col = get(m.color), W = get(m.weight), J = get(m.joint), A = 9, attr = new Float32Array(count * A);
        // A coarse sum of where its bones are tells places that move differently apart.
        const where = m.inverses.map((e) => [e[12], e[13], e[14]]);
        for (let i = 0; i < count; i++) {
            attr.set([normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2], col[i * 4], col[i * 4 + 1], col[i * 4 + 2]], i * A);
            const plain = m.name === "Face"; attr[i * A + 3 + 3] = plain ? uv[i * 2] / 100 : (uv[i * 2] % 10) ; attr[i * A + 7] = plain ? uv[i * 2 + 1] / 100 : uv[i * 2 + 1];
            let s = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 65535, b = where[J[i * 4 + k]]; s += w * (b[0] + b[1] * 1.7 + b[2] * 2.3); } attr[i * A + 8] = s;
        }
        const share = { Face: 0.45, Hair: 0.45, Coat: 0.34, Legs: 0.28, Torso: 0.30 }[m.name] ?? 0.4, want = Math.floor(index.length * Math.min(1, share * +keep / 0.35) / 3) * 3;
        const [less, error] = simple.simplifyWithAttributes(index, P, 3, attr, A, [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 1, 1, 0.25], null, want, m.name === "Face" ? 0.004 : 0.012, []); index = less; m.error = error;
    }
    const atlas = new watlas.Atlas(); 
    // The drawn part of her face is cut out and gets nine times the pixels: her eyes are small and looked at most.
    let shape = P, turned = normal, all = index; const origin = Array.from({ length: count }, (_v, i) => i);
    if (m.name === "Face") {
        const uv = get(m.uv), drawn = (i) => Math.abs(uv[i * 2]) < 76 && uv[i * 2 + 1] > 1405 && uv[i * 2 + 1] < 1560, copy = new Map(), p = [...P], q = [...normal]; all = index.slice();
        for (let t = 0; t < all.length; t += 3) { if (!drawn(all[t]) || !drawn(all[t + 1]) || !drawn(all[t + 2])) { continue; }
            for (let k = t; k < t + 3; k++) { const i = all[k]; if (!copy.has(i)) { copy.set(i, origin.length); origin.push(i); p.push(P[i * 3] * 3, P[i * 3 + 1] * 3, P[i * 3 + 2] * 3); q.push(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]); } all[k] = copy.get(i); } }
        shape = Float32Array.from(p); turned = Float32Array.from(q);
    }
    atlas.addMesh({ vertexPositionData: shape, vertexCount: origin.length, vertexPositionStride: 12, vertexNormalData: turned, vertexNormalStride: 12, indexData: all, indexCount: all.length });
    atlas.generate({ maxCost: 6, normalDeviationWeight: 1.2, maxIterations: 1 }, { padding: 4, resolution: 2048, bilinear: true, bruteForce: false, blockAlign: false, rotateCharts: true });
    const got = atlas.getMesh(0), V = got.vertexCount, from = new Uint32Array(V), flat = new Float32Array(V * 2), idx = new Uint32Array(got.indexCount); got.getIndexArray(idx);
    for (let i = 0; i < V; i++) { const v = got.getVertex(i); from[i] = origin[v.xref]; flat[i * 2] = v.uv[0] / atlas.width; flat[i * 2 + 1] = v.uv[1] / atlas.height; }
    const pick = (ref, k) => { const a = get(ref), b = new a.constructor(V * k); for (let i = 0; i < V; i++) { for (let c = 0; c < k; c++) { b[i * k + c] = a[from[i] * k + c]; } } return put(b); };
    console.log(m.name, "triangles", I.length / 3, "->", idx.length / 3, "vertices", V, "sheet", atlas.width, atlas.height, "sheets", atlas.atlasCount, "error", (m.error ?? 0).toFixed(4), ((Date.now() - began) / 1000).toFixed(1) + " s");
    for (const [k, c] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 4], ["joint", 4], ["weight", 4]]) { m[k] = pick(m[k], c); }
    m.flat = put(flat); m.index = put(idx); atlas.delete();
}
if (only) { process.exit(0); }
for (const c of head.clips) { for (const t of c.tracks) { t.times = put(get(t.times)); t.values = put(get(t.values)); } }
const text = Buffer.from(JSON.stringify(head)), padded = Buffer.concat([text, Buffer.alloc((8 - text.length % 8) % 8, 32)]), first = Buffer.alloc(8); first.writeUInt32LE(padded.length, 0);
writeFileSync(out, Buffer.concat([first, padded, ...blobs])); console.log(out, ((size + padded.length) / 1e6).toFixed(1), "MB");
