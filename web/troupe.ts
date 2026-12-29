// @ts-nocheck
/** Pictures of the cast, each in the game's own drawing: `shot(name, clip, at, turn)`. All are seen from the same distance, so sizes compare. */
import { AmbientLight, AnimationMixer, DirectionalLight, NoToneMapping, OrthographicCamera, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { loads } from "./textures"; import { unpack } from "./unpack"; import { CAST } from "./cast"; import { wardrobe, plain } from "../app/src/look";
import { paintPilot } from "PLAYER/look"; import { updateToon } from "PLAYER/toon"; import { KEY } from "WORLD/light";
const made = new Map(); let r;
async function load(name) {
    if (made.has(name)) { return made.get(name); }
    const { root, clips } = unpack(await (await fetch(name + ".bin")).arrayBuffer()), scene = new Scene(); root.updateMatrixWorld(true);
    const sun = new DirectionalLight(0xffffff, 2.2); sun.position.copy(KEY).multiplyScalar(10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -3 }); scene.add(sun, new AmbientLight(0xffffff, 1.3), root);
    const { face } = paintPilot(root); face.mood = 1; await Promise.all(loads);
    if (!CAST[name].creature) { const w = wardrobe(root); w.wear({ ...plain(), ...CAST[name].look, colors: CAST[name].look.colors ?? {} }); if (w.missing.length) { console.error(name, w.missing.slice(0, 3)); } }
    const x = { root, scene, face, mixer: new AnimationMixer(root), clips }; made.set(name, x); return x;
}
export async function shot(name, clip, at, turn, w = 420, h = 700, high = 2.75, y = 1.24, x = 0) {
    if (!r) { r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; } r.setSize(w, h); r.setClearColor(0xe9e2d6, 1);
    const m = await load(name), c = m.clips.find((k) => k.name.startsWith(clip)), cam = new PerspectiveCamera(10, w / h, 0.1, 100), far = high / 2 / Math.tan(5 * Math.PI / 180); m.mixer.stopAllAction(); m.mixer.clipAction(c).play(); m.mixer.setTime(at * c.duration);
    cam.position.set(Math.sin(turn) * far + x, y, Math.cos(turn) * far); cam.lookAt(x, y, 0); cam.updateMatrixWorld(true); m.root.updateMatrixWorld(true); updateToon(cam); m.face.update(cam, 0.0001); r.render(m.scene, cam); return r.domElement.toDataURL();
}
