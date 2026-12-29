// @ts-nocheck
/** Lets chains of bones swing through every clip and writes that into the clips, closed at the loop: for hair and cloth given after the first bake. */
import { AnimationMixer, Quaternion, QuaternionKeyframeTrack, Vector3 } from "three";
import { Dangle } from "../suzu/models/dangle"; import { GAITS } from "../suzu/models/gaits";
export function swing(root, clips, sets) {
    const bones = sets.flatMap((s) => s.chains.flatMap((c) => Array.from({ length: s.joints }, (_, i) => root.getObjectByName(`${c}_${i}`)))).filter(Boolean), rest = bones.map((b) => b.quaternion.clone()), wind = new Vector3();
    for (const clip of clips) {
        const T = clip.duration, n = Math.max(8, Math.round(T * 30)), dt = T / n, warm = Math.ceil(1.2 / T) * n, speed = GAITS.find((g) => g.name === clip.name)?.speed ?? 0, mixer = new AnimationMixer(root); mixer.clipAction(clip).play();
        bones.forEach((b, i) => b.quaternion.copy(rest[i])); root.updateMatrixWorld(true); const loose = new Dangle(root, sets), keys = bones.map(() => []), shots = [];
        for (let k = 0; k <= warm + 2 * n; k++) { mixer.setTime((k % n) * dt); root.updateMatrixWorld(true); const w = Math.PI * 2 / T * k * dt; wind.set(0.35 * Math.sin(w), 0, 0.25 * Math.cos(w) - speed); loose.update(wind, dt); if (k >= warm) { shots.push(bones.map((b) => b.quaternion.clone())); } }
        bones.forEach((b, i) => { const last = new Quaternion(); for (let k = 0; k <= n; k++) { const q = shots[k + n][i].clone().slerp(shots[k][i], k / n); if (k && q.dot(last) < 0) { q.set(-q.x, -q.y, -q.z, -q.w); } last.copy(q); keys[i].push(q.x, q.y, q.z, q.w); } });
        mixer.stopAllAction(); mixer.uncacheRoot(root); const times = Array.from({ length: n + 1 }, (_, i) => i * dt); clip.tracks = clip.tracks.filter((t) => !bones.some((b) => t.name === b.name + ".quaternion")); bones.forEach((b, i) => { clip.tracks.push(new QuaternionKeyframeTrack(b.name + ".quaternion", times, keys[i])); });
    }
    bones.forEach((b, i) => b.quaternion.copy(rest[i])); root.updateMatrixWorld(true);
}
