// @ts-nocheck
// A plain reader, that knows nothing of how she was made: what a game sees.
import { AmbientLight, AnimationMixer, Color, DirectionalLight, NoToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from "three-real";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
export async function look(url, w, h) {
    const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(w, h); r.toneMapping = NoToneMapping; document.body.append(r.domElement);
    const g = await new GLTFLoader().loadAsync(url), s = new Scene(), c = new PerspectiveCamera(28, w / h, 0.05, 50), m = new AnimationMixer(g.scene); s.background = new Color(0xc9ccd4); s.add(g.scene, new AmbientLight(0xffffff, 2.0)); const sun = new DirectionalLight(0xffffff, 1.6); sun.position.set(1.5, 2.5, 3); s.add(sun); g.scene.traverse((o) => { o.frustumCulled = false; });
    return (clip, at, turn, y, far) => { m.stopAllAction(); const a = g.animations.find((x) => x.name === clip); m.clipAction(a).play(); m.setTime(at * a.duration); c.position.set(Math.sin(turn) * far, y, Math.cos(turn) * far); c.lookAt(0, y, 0); r.render(s, c); return r.domElement.toDataURL(); };
}
