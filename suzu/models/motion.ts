import { AnimationClip, AnimationMixer, KeyframeTrack, Object3D, Quaternion, QuaternionKeyframeTrack, SkinnedMesh, Vector3, VectorKeyframeTrack } from "three";
import { Knees } from "../src/player/knees";
import { Springs } from "../src/player/springs";
import { Cloth, slicesOf } from "./cloth";
import { GAITS } from "./gaits";
import { BEHIND } from "./hair";
import { Dangle } from "./dangle";
import { CHAINS, CUFF, ROWS } from "./outfit";
import { mix } from "./sculpt";

declare const process: { env: Record<string, string | undefined> };

/**
 * Everything that hangs on her is simulated here, once, and written into her clips: skirt, hair, tail, ears and the flesh of her knees. A game only has to play
 * them. Each loop is run until it repeats, and closed.
 */
const FPS = 60, KEEP = 2;
export function settle(model: Object3D, clips: AnimationClip[]): AnimationClip[] {
    model.updateMatrixWorld(true);
    const find = (n: string): Object3D => { const o = model.getObjectByName(n); if (!o) { throw new Error("she has no " + n); } return o; };
    const moved: Object3D[] = [], hair = new Set<string>();
    model.traverse((o) => { if (/^(skirt\d+|hair\d+|tail|ear_[lr]|knee_[lr]|sleeve_[lr]\d|bow\d|bowtail\d|cord\d)_\d+$/.test(o.name)) { moved.push(o); } if (/^hair\d+_0$/.test(o.name)) { hair.add(o.name.slice(0, -2)); } });
    const all: Object3D[] = []; model.traverse((o) => { all.push(o); });
    const rest = all.map((o) => ({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }));
    const legs = find("Legs") as SkinnedMesh, limbs = ["_l", "_r"].map((t) => [...slicesOf(legs, find("thigh" + t), find("calf" + t), 10, 0.05, 0.98), ...slicesOf(legs, find("calf" + t), find("foot" + t), 4, 0.06, 0.45)]);
    console.log("leg slices", limbs[0].map((s) => (s.r * 1000).toFixed(0)).join(" "));
    const locks = ["hair7", "hair8"], X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), q = new Quaternion(), up = new Quaternion();
    return clips.map((clip) => {
        const began = Date.now();
        for (const r of rest) { r.o.position.copy(r.p); r.o.quaternion.copy(r.q); r.o.scale.copy(r.s); }
        model.updateMatrixWorld(true);
        const speed = GAITS.find((g) => g.name === clip.name)?.speed ?? 0, run = Math.min(1, speed / 6), T = clip.duration, n = Math.max(8, Math.round(T * FPS)), dt = T / n;
        const knees = new Knees(model), springs = new Springs(model, [
            { chains: [...hair].filter((h) => !locks.includes(h)), stiff: 22, loose: 13, damping: 0.52, air: 1.1, inertia: 0.25, weight: 6, limit: 0.17, guide: { depth: BEHIND } },
            { chains: locks, stiff: 25, loose: 15, damping: 0.68, air: 0.6, inertia: 0.15, weight: 6, limit: 0.17, lies: { on: find("Torso") as SkinnedMesh, hold: [0.10, 0.55, 0.9, 0.9], loose: [0.014, 0.010, 0.008, 0.008], aside: [0.030, 0.022, 0.018, 0.018] } },
            { chains: ["tail"], stiff: 10, loose: 6, damping: 0.42, air: 0.8, inertia: 0.35, weight: 1.5, limit: 0.20 },
        ], find("spine_03"));
        const cloth = new Cloth(model, { name: "skirt", chains: CHAINS, rows: ROWS, hips: "pelvis", gap: Number(process.env.GAP ?? 0.017), stiff: 80, damping: 3.2, air: 1.6, swing: 0.085 }, limbs);
        const cuffs = (t: string): string[] => Array.from({ length: CUFF }, (_v, i) => `sleeve_${t}${i}`);
        const loose = new Dangle(model, [
            ...["l", "r"].map((t) => ({ chains: cuffs(t), stiff: 18, loose: 11, damping: 0.5, air: 1.8, sag: 0.55, limit: 0.45, core: { a: find("lowerarm_" + t), b: find("hand_" + t), r: 0.040 } })),
            { chains: ["bow0", "bow1"], stiff: 26, loose: 20, damping: 0.40, air: 1.5, sag: 0.12, limit: 0.25 }, { chains: ["bowtail0", "bowtail1"], stiff: 17, loose: 11, damping: 0.45, air: 2.2, sag: 0.5, limit: 0.35 }, { chains: ["cord0", "cord1"], stiff: 18, loose: 14, damping: 0.35, air: 1.0, sag: 0.6, limit: 0.45 },
        ]);
        const mixer = new AnimationMixer(model); mixer.clipAction(clip).play();
        const tail = find("tail_0"), tailed = tail.quaternion.clone(), ears = ["ear_l_0", "ear_r_0"].map(find), stood = ears.map((e) => e.quaternion.clone());
        const velocity = new Vector3(0, 0, speed), wind = new Vector3(), hop = (t: number, at: number): number => { const x = (t - at) / 0.32; return x > 0 && x < 1 ? Math.sin(x * Math.PI * 2) * (1 - x) : 0; };
        // What is played once (a jump) starts from rest in its first pose, and nothing has to meet at its end.
        const once = !/_Loop$/.test(clip.name), lead = Math.round(1.5 / dt), warm = Math.max(1, Math.ceil(2 / T)), shots: { p: Vector3; q: Quaternion; s: Vector3 }[][] = [], wags = Math.max(1, Math.round(T / 3.2)) / T;
        for (let k = 0; k <= (once ? lead + n : n * (warm + KEEP)); k++) {
            const t = k * dt, inLoop = once ? Math.min(T - 1e-4, Math.max(0, k - lead) * dt) : (k % n) * dt;
            mixer.setTime(inLoop); tail.quaternion.copy(tailed); model.updateMatrixWorld(true);
            tail.parent!.getWorldQuaternion(up);
            tail.quaternion.copy(up.clone().invert().multiply(q.setFromAxisAngle(Y, Math.sin(t * wags * Math.PI * 2) * mix(0.30, 0.13, run))).multiply(up).multiply(tailed));
            ears.forEach((e, i) => { const a = T > 2.5 ? hop(inLoop, 0.8 + i * 0.7) * 0.30 : 0; e.quaternion.copy(stood[i]).multiply(q.setFromAxisAngle(X, a - 0.12 * run)); });
            model.updateMatrixWorld(true); knees.update(); model.updateMatrixWorld(true);
            if (k > 0) { springs.update(new Vector3(), velocity, 0, t, dt); }
            const w = Math.PI * 2 / T * t; wind.set(0.35 * Math.sin(w) + 0.2 * Math.sin(2 * w + 1), 0, -speed + 0.25 * Math.cos(w));
            model.updateMatrixWorld(true); cloth.update(wind, dt); loose.update(wind, dt);
            if (k >= (once ? lead : n * warm)) { shots.push(moved.map((o) => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }))); }
        }
        mixer.stopAllAction(); mixer.uncacheRoot(model);
        // The start of the loop is taken from the round after it, so that the end meets it.
        const times = Array.from({ length: n + 1 }, (_v, i) => i * dt), tracks: KeyframeTrack[] = clip.tracks.filter((x) => !moved.some((o) => x.name.startsWith(o.name + ".")));
        moved.forEach((o, m) => {
            const P: number[] = [], Q: number[] = [], S: number[] = [], last = new Quaternion();
            for (let i = 0; i <= n; i++) {
                const A = shots[i][m], B = once ? A : shots[i + n][m], f = i / n, turn = B.q.clone().slerp(A.q, f);
                if (i > 0 && turn.dot(last) < 0) { turn.set(-turn.x, -turn.y, -turn.z, -turn.w); }
                last.copy(turn); Q.push(turn.x, turn.y, turn.z, turn.w); P.push(...B.p.clone().lerp(A.p, f).toArray()); S.push(...B.s.clone().lerp(A.s, f).toArray());
            }
            tracks.push(new QuaternionKeyframeTrack(o.name + ".quaternion", times, Q));
            if (/^(skirt|knee)/.test(o.name)) { tracks.push(new VectorKeyframeTrack(o.name + ".position", times, P)); }
            if (/^knee/.test(o.name)) { tracks.push(new VectorKeyframeTrack(o.name + ".scale", times, S)); }
        });
        for (const r of rest) { r.o.position.copy(r.p); r.o.quaternion.copy(r.q); r.o.scale.copy(r.s); }
        model.updateMatrixWorld(true);
        console.log("settled", clip.name, ((Date.now() - began) / 1000).toFixed(1), "s");
        return new AnimationClip(clip.name, T, tracks);
    });
}

/** Plays every clip and looks for skin that has come out through the skirt. Gives, for each clip, the points found and how far the worst stands out, in mm. */
export function pierced(model: Object3D, clips: AnimationClip[], hemRow: number, across: number): Record<string, { points: number; worst: number; where: string }> {
    const legs = model.getObjectByName("Legs") as SkinnedMesh, coat = model.getObjectByName("Coat") as SkinnedMesh, lp = legs.geometry.getAttribute("position"), out: Record<string, { points: number; worst: number; where: string }> = {};
    const skin: number[] = []; for (let i = 0; i < lp.count; i++) { const y = lp.getY(i); if (y > 0.50 && y < 0.97 && i % 3 === 0) { skin.push(i); } }
    const w = across + 1, rows = hemRow + 1, P = Array.from({ length: w * rows }, () => new Vector3()), N = P.map(() => new Vector3()), a = new Vector3(), b = new Vector3(), p = new Vector3(), cell = 0.03;
    for (const clip of clips) {
        const mixer = new AnimationMixer(model); mixer.clipAction(clip).play();
        const found = { points: 0, worst: 0, where: "" }, frames = Math.min(24, Math.round(clip.duration * 24));
        for (let f = 0; f < frames; f++) {
            mixer.setTime((f + 0.37) / frames * clip.duration); model.updateMatrixWorld(true); legs.skeleton.update(); coat.skeleton.update();
            const near = new Map<string, number[]>(), key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
            for (let i = 0; i < P.length; i++) { coat.getVertexPosition(i, P[i]); const k = key(Math.floor(P[i].x / cell), Math.floor(P[i].y / cell), Math.floor(P[i].z / cell)); if (near.has(k)) { near.get(k)!.push(i); } else { near.set(k, [i]); } }
            for (let v = 0; v < rows; v++) { for (let u = 0; u < w; u++) { const i = v * w + u; a.copy(P[v * w + (u + 1) % across]).sub(P[v * w + (u + across - 1) % across]); b.copy(P[Math.min(rows - 1, v + 1) * w + u]).sub(P[Math.max(0, v - 1) * w + u]); N[i].crossVectors(a, b).normalize(); } }
            for (const s of skin) {
                legs.getVertexPosition(s, p); let best = 1, at = -1;
                const X = Math.floor(p.x / cell), Y = Math.floor(p.y / cell), Z = Math.floor(p.z / cell);
                for (let x = X - 1; x <= X + 1; x++) { for (let y = Y - 1; y <= Y + 1; y++) { for (let z = Z - 1; z <= Z + 1; z++) { for (const i of near.get(key(x, y, z)) ?? []) { const far = p.distanceToSquared(P[i]); if (far < best) { best = far; at = i; } } } } }
                // Skin that hangs below the hem has the hem's own rows nearest. And what comes through a whole cloth has some of it close by.
                if (at < w * 3 || best > 0.025 * 0.025) { continue; }
                const deep = a.copy(p).sub(P[at]).dot(N[at]);
                if (deep > 0.001) { found.points++; if (deep > found.worst) { found.worst = deep; found.where = `t=${(f / frames).toFixed(2)} row ${Math.floor(at / w)} round ${((at % w) / across).toFixed(2)}`; } }
            }
        }
        found.worst = Math.round(found.worst * 10000) / 10; out[clip.name] = found; mixer.stopAllAction(); mixer.uncacheRoot(model);
    }
    return out;
}
