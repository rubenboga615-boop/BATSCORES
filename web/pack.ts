/** Writes a baked character to one file: a JSON head, then the arrays it names. */
// @ts-nocheck
import { writeFileSync } from "fs"; import { SkinnedMesh, Bone } from "three";
export function pack(model, file) {
    const { root, animations } = model, blobs = []; let size = 0;
    const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = size; blobs.push(b); size += b.length; const pad = (4 - size % 4) % 4; if (pad) { blobs.push(Buffer.alloc(pad)); size += pad; } return [a.constructor.name, at, a.length]; };
    const half = (a, k) => put(Int16Array.from(a, (v) => Math.round(Math.max(-1, Math.min(1, v)) * k)));
    const bones = [], ids = new Map(), meshes = [];
    root.traverse((o) => { if (!(o instanceof SkinnedMesh)) { ids.set(o, bones.length); bones.push({ name: o.name, bone: o instanceof Bone, up: o.parent ? ids.get(o.parent) ?? -1 : -1, p: o.position.toArray(), q: o.quaternion.toArray(), s: o.scale.toArray() }); } });
    root.traverse((o) => { if (o instanceof SkinnedMesh) {
        const g = o.geometry, plainly = (a) => a.normalized ? Float32Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize)) : a.array, w = plainly(g.attributes.skinWeight), sums = Uint16Array.from(w, (v) => Math.round(v * 65535));
        meshes.push({ name: o.name, position: put(Float32Array.from(g.attributes.position.array)), normal: half(plainly(g.attributes.normal), 32767), uv: put(Float32Array.from(g.attributes.uv.array)), color: put(Float32Array.from(g.attributes.color.array)), joint: put(Uint16Array.from(g.attributes.skinIndex.array)), weight: put(sums), index: put(Uint32Array.from(g.index.array)),
            joints: o.skeleton.bones.map((b) => ids.get(b)), inverses: o.skeleton.boneInverses.map((m) => m.toArray()) });
    } });
    const clips = animations.map((c) => ({ name: c.name, duration: c.duration, tracks: c.tracks.map((t) => ({ name: t.name, type: t.ValueTypeName, times: put(Float32Array.from(t.times)), values: t.ValueTypeName === "quaternion" ? half(t.values, 32767) : put(Float32Array.from(t.values)) })) }));
    const head = Buffer.from(JSON.stringify({ bones, meshes, clips })), n = Buffer.alloc(8), padded = Buffer.concat([head, Buffer.alloc((8 - head.length % 8) % 8, 32)]);
    n.writeUInt32LE(padded.length, 0); writeFileSync(file, Buffer.concat([n, padded, ...blobs])); console.log(file, ((size + padded.length) / 1e6).toFixed(1), "MB");
}
