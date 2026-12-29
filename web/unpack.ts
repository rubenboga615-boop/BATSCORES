/** Reads what pack.ts wrote. */
// @ts-nocheck
import { AnimationClip, Bone, BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, NumberKeyframeTrack, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, VectorKeyframeTrack } from "three";
const KIND = { Float32Array, Int16Array, Uint8Array, Uint16Array, Uint32Array };
export function unpack(buffer) {
    const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))), base = 8 + n, get = ([k, at, len]) => new KIND[k](buffer, base + at, len);
    const nodes = head.bones.map((b) => { const o = b.bone ? new Bone() : new Group(); o.name = b.name; o.position.fromArray(b.p); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; });
    head.bones.forEach((b, i) => { if (b.up >= 0) { nodes[b.up].add(nodes[i]); } });
    const root = nodes[0]; root.updateMatrixWorld(true);
    for (const m of head.meshes) {
        const g = new BufferGeometry(), set = (k, a, size, norm = false) => g.setAttribute(k, new BufferAttribute(a, size, norm));
        set("position", get(m.position), 3); set("normal", get(m.normal), 3, true); set("uv", get(m.uv), 2); set("color", get(m.color), 4); set("skinIndex", get(m.joint), 4); set("skinWeight", get(m.weight), 4, true);
        if (m.flat) { set("flat_", get(m.flat), 2); }
        g.setIndex(new BufferAttribute(get(m.index), 1));
        const mesh = new SkinnedMesh(g, new MeshStandardMaterial()); mesh.name = m.name; root.add(mesh);
        mesh.bind(new Skeleton(m.joints.map((i) => nodes[i]), m.inverses.map((e) => new Matrix4().fromArray(e))), new Matrix4());
    }
    const clips = head.clips.map((c) => new AnimationClip(c.name, c.duration, c.tracks.map((t) => { let v = get(t.values); if (v instanceof Int16Array) { v = Float32Array.from(v, (x) => x / 32767); } return new (t.type === "quaternion" ? QuaternionKeyframeTrack : t.type === "vector" ? VectorKeyframeTrack : NumberKeyframeTrack)(t.name, get(t.times), v); })));
    return { root, clips };
}
