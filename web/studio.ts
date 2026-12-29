// @ts-nocheck
import { AmbientLight, Bone, Color, DirectionalLight, LinearToneMapping, PCFShadowMap, PerspectiveCamera, Quaternion, Scene, TextureLoader, Vector3, WebGLRenderer } from "three";
import { assets } from "clay"; import { unpack } from "./unpack";
import { ARMS_DOWN } from "MODELS/rig"; import { Knees } from "PLAYER/knees"; import { paintPilot } from "PLAYER/look"; import { updateToon } from "PLAYER/toon"; import { KEY } from "WORLD/light";
const q = new URLSearchParams(location.search), loads = []; assets.texture = (p) => { let ok; loads.push(new Promise((r) => { ok = r; })); return new TextureLoader().load(p.replace("assets/", "/" + q.get("assets") + "/"), ok); };
const size = +(q.get("size") ?? 900), renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(size, size); document.body.style.margin = 0; document.body.append(renderer.domElement);
renderer.toneMapping = LinearToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
const scene = new Scene(); scene.background = new Color(0xc6c9d0);
const sun = new DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.position.copy(KEY).multiplyScalar(10); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 2, bottom: -2 }); scene.add(sun, new AmbientLight(0xffffff, 1));
const { root: her, clips } = unpack(await (await fetch(q.get("model"))).arrayBuffer()); scene.add(her); her.updateMatrixWorld(true);
const knees = new Knees(her), { face } = paintPilot(her), camera = new PerspectiveCamera(5, 1, 0.05, 100); await Promise.all(loads);
if (q.get("mood")) { face.mood = +q.get("mood"); }
const bone = (n) => her.getObjectByName(n), rest = new Map(); her.traverse((o) => { if (o instanceof Bone) { rest.set(o, o.quaternion.clone()); } });
const turn = (name, x, y, z, a) => { const b = bone(name), w = new Quaternion().setFromAxisAngle(new Vector3(x, y, z).normalize(), a * Math.PI / 180).multiply(b.getWorldQuaternion(new Quaternion())); b.quaternion.copy(b.parent.getWorldQuaternion(new Quaternion()).invert().multiply(w)); b.updateMatrixWorld(true); };
rest.forEach((r, b) => b.quaternion.copy(r)); her.updateMatrixWorld(true);
for (const [t, s] of [["_l", -1], ["_r", 1]]) { turn("upperarm" + t, 0, 0, 1, s * (76 - ARMS_DOWN)); turn("lowerarm" + t, 1, 0, 0, -8); }
window.shoot = (a, y, high, up = 0, x = 0) => { a *= Math.PI / 180; const far = high / 2 / Math.tan(camera.fov * Math.PI / 360), mid = new Vector3(x * Math.cos(a), y, -x * Math.sin(a)); camera.position.set(mid.x + Math.sin(a) * far, y + up * far, mid.z + Math.cos(a) * far); camera.lookAt(mid); camera.updateMatrixWorld(); her.updateMatrixWorld(true); updateToon(camera); face.update(camera, 0); knees.update(); renderer.render(scene, camera); };
window.ready = true;
