// @ts-nocheck
/** The view of the character, and the writing of the file. Everything runs on the phone. */
import { AmbientLight, AnimationMixer, Color, DirectionalLight, Fog, Mesh, MeshStandardMaterial, NoToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from "three";
import { loads } from "../../web/textures"; import { unpack } from "../../web/unpack"; import { make } from "../../web/export";
import { paintPilot } from "PLAYER/look"; import { updateToon } from "PLAYER/toon"; import { KEY } from "WORLD/light";
import { resize, wardrobe } from "./look";
import { WebIO } from "@gltf-transform/core"; import { dedup, prune, resample } from "@gltf-transform/functions";
export { SLOTS, hexOf, plain } from "./look";

export async function open(host, bytes) {
    const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); host.prepend(renderer.domElement);
    renderer.toneMapping = NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    const scene = new Scene(); scene.background = new Color(0xe7dccb); scene.fog = new Fog(0xe7dccb, 7, 22);
    const sun = new DirectionalLight(0xffffff, 2.2); sun.position.copy(KEY).multiplyScalar(8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
    scene.add(sun, new AmbientLight(0xfff4e6, 1.3));
    const floor = new Mesh(new PlaneGeometry(200, 200), new MeshStandardMaterial({ color: 0xd8c8b0, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const { root, clips } = unpack(bytes); scene.add(root); root.updateMatrixWorld(true);
    const { face } = paintPilot(root); face.mood = 1; const clothes = wardrobe(root); await Promise.all(loads);
    const mixer = new AnimationMixer(root), actions = new Map(clips.map((c) => [c.name.replace("_Loop", ""), mixer.clipAction(c)])); let now = actions.get("Idle"); now.play();
    const camera = new PerspectiveCamera(28, 1, 0.05, 200), view = { turn: 0.4, up: 0.05, far: 4.4, y: 0.9, spin: false };
    let ratio = Math.min(2, devicePixelRatio);
    const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) { return; } renderer.setPixelRatio(ratio); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }; size(); new ResizeObserver(size).observe(host);
    let slow = 0, tall = 1;
    const draw = (dt) => {
        if (view.spin) { view.turn += dt * 0.3; }
        mixer.update(dt); root.updateMatrixWorld(true);
        const far = view.far * Math.max(1, 0.62 / camera.aspect) , y = view.y * tall;
        camera.position.set(Math.sin(view.turn) * Math.cos(view.up) * far, Math.max(0.05, y + Math.sin(view.up) * far), Math.cos(view.turn) * Math.cos(view.up) * far); camera.lookAt(0, y, 0); camera.updateMatrixWorld(true);
        face.update(camera, dt); updateToon(camera); renderer.render(scene, camera);
        // A phone that cannot keep up gets fewer pixels, never fewer than one to a point.
        slow = dt > 0.040 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); slow = 0; size(); }
    };
    return {
        view, draw, missing: clothes.missing, canvas: renderer.domElement,
        play(name) { const next = actions.get(name); if (!next || next === now) { return; } now.fadeOut(0.3); now = next; now.reset().fadeIn(0.3).play(); },
        wear(look) { clothes.wear(look); tall = look.height / 170; root.scale.setScalar(tall); },
        photo() { draw(0); return renderer.domElement.toDataURL("image/jpeg", 0.8); },
    };
}

/** Bytes of a GLB of her as she looks now. `fine` 1 or 0.5 for the sheets. `say` hears how far it is. */
export async function write(bytes, look, fine, say) {
    say("Peinture des textures…");
    const { glb } = await make(bytes, look.name, (root, clips) => { const c = wardrobe(root); if (c.missing.length) { throw Error(c.missing.join()); } c.wear(look); resize(root, clips, look.height / 170); }, fine);
    say("Allègement des animations…"); await new Promise((r) => setTimeout(r, 30));
    const io = new WebIO(), doc = await io.readBinary(new Uint8Array(glb));
    await doc.transform(resample({ tolerance: 0.0002 }), dedup(), prune({ keepLeaves: true }));
    doc.getRoot().getAsset().copyright = "Built with a method and code after anime-pilot, (c) 2026 Andrew DiZenzo, MIT License";
    return io.writeBinary(doc);
}
