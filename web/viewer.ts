// @ts-nocheck
import { AnimationMixer, Color, DirectionalLight, Fog, AmbientLight, Mesh, MeshStandardMaterial, NoToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, TextureLoader, WebGLRenderer } from "three";
import { assets } from "clay"; import { unpack } from "./unpack";
import { GAITS } from "MODELS/gaits"; import { paintPilot } from "PLAYER/look"; import { updateToon } from "PLAYER/toon"; import { KEY } from "WORLD/light";
const loads = []; assets.texture = (p) => { let ok; loads.push(new Promise((r) => { ok = r; })); return new TextureLoader().load(p.replace("assets/textures/", ""), ok); };
export async function start(host, file, test = false) {
    const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: test }); host.append(renderer.domElement);
    renderer.toneMapping = NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    const scene = new Scene(); scene.background = new Color(0xe7dccb); scene.fog = new Fog(0xe7dccb, 6, 20);
    const sun = new DirectionalLight(0xffffff, 2.2); sun.position.copy(KEY).multiplyScalar(8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4; Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
    scene.add(sun, new AmbientLight(0xfff4e6, 1.3));
    const floor = new Mesh(new PlaneGeometry(200, 200), new MeshStandardMaterial({ color: 0xd8c8b0, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const buffer = typeof file === "string" ? await (await fetch(file)).arrayBuffer() : file, { root: model, clips } = unpack(buffer); scene.add(model); model.updateMatrixWorld(true);
    const camera = new PerspectiveCamera(28, 1, 0.05, 200);
    const { face } = paintPilot(model); face.mood = 1;
    await Promise.all(loads);
    const mixer = new AnimationMixer(model), paces = [{ name: "Idle_Loop", speed: 0 }, ...GAITS].filter((g) => clips.some((c) => c.name === g.name)).map((g) => ({ name: g.name, speed: g.speed, action: mixer.clipAction(clips.find((c) => c.name === g.name)) }));
    let now = 0; paces[0].action.play();
    const set = (i) => { if (i === now) { return; } paces[now].action.fadeOut(0.35); now = i; paces[i].action.reset().fadeIn(0.35).play(); };
    const view = { turn: 0.45, up: 0.05, far: 4.4, y: 0.90, spin: true };
    const size = () => { const w = host.clientWidth, h = host.clientHeight; renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }; size(); new ResizeObserver(size).observe(host);
    const step = (dt) => {
        if (view.spin) { view.turn += dt * 0.25; }
        // Cloth, hair, tail and ears are in the clips.
        mixer.update(dt); model.updateMatrixWorld(true);
        const tall = Math.max(1, 0.62 / camera.aspect), far = view.far * tall;
        camera.position.set(Math.sin(view.turn) * Math.cos(view.up) * far, view.y + Math.sin(view.up) * far, Math.cos(view.turn) * Math.cos(view.up) * far); camera.lookAt(0, view.y, 0); camera.updateMatrixWorld(true);
        face.update(camera, dt); updateToon(camera); renderer.render(scene, camera);
    };
    return { step, set, view, face, paces, canvas: renderer.domElement };
}
