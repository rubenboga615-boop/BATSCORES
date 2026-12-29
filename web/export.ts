// @ts-nocheck
// Runs in the browser: draws each part's paint flat on its own sheet, and writes a plain GLB that any engine reads.
import { BufferAttribute, CanvasTexture, LinearFilter, LinearSRGBColorSpace, Mesh, MeshStandardMaterial, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RGBAFormat, SRGBColorSpace, Scene, ShaderMaterial, SkinnedMesh, UnsignedByteType, Vector2, WebGLRenderTarget, WebGLRenderer } from "three";
import { ShaderMaterial as Plain } from "three-real";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { loads } from "./textures"; import { unpack } from "./unpack"; import { paintPilot } from "PLAYER/look";
import { CAST } from "./cast"; import { plain, wardrobe } from "../app/src/look";
/** Dresses one of the cast in the colours cast.ts gives. */
export const wear = (as) => (root) => { if (!CAST[as].creature) { wardrobe(root).wear({ ...plain(), ...CAST[as].look, colors: CAST[as].look.colors ?? {} }); } };
/** Pixels a side of each part's sheet. */
const SIZE = { Face: 2048, Hair: 1024, Torso: 1024, Legs: 1024, Coat: 2048 };
/** `file` is an address or the bytes themselves; `change(root, clips)` may alter her once she is painted; `fine` scales the sheets. */
export async function make(file, name, change = (root, clips) => {}, fine = 1) {
    const renderer = new WebGLRenderer(); renderer.autoClear = false;
    const { root, clips } = unpack(typeof file === "string" ? await (await fetch(file)).arrayBuffer() : file); root.updateMatrixWorld(true);
    const meshes = []; root.traverse((o) => { if (o instanceof SkinnedMesh) { meshes.push(o); } });
    const { face } = paintPilot(root); face.mood = 1; await Promise.all(loads); change(root, clips); face.update({ position: { x: 0, y: 1.5, z: 4 } }, 0.001);
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), sheets = {};
    for (const m of meshes) {
        const size = SIZE[m.name] * fine * 2, paint = m.material, target = (type = UnsignedByteType) => new WebGLRenderTarget(size, size, { format: RGBAFormat, type, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
        // The part's own shader, laid out flat and lit from everywhere alike.
        const fragment = paint.fragmentShader, main = fragment.indexOf("void main() {"), flat = new ShaderMaterial({ uniforms: paint.uniforms, lights: true, side: 2, blending: NoBlending, depthTest: false,
            vertexShader: `attribute vec2 flat_; varying vec4 vPaint; varying vec2 vArt; varying vec3 vN; varying vec3 vWorld; varying vec3 vLamp;
void main() { vPaint = color; vPaint.a = color.a - floor(color.a); vArt = uv; vN = normal; vWorld = position; vLamp = vec3(0.0); gl_Position = vec4(flat_ * 2.0 - 1.0, 0.0, 1.0); }`,
            fragmentShader: fragment.slice(0, main).replace("#include <shadowmask_pars_fragment>", "").replace("#include <shadowmap_pars_fragment>", "").replace("#include <lights_pars_begin>", "") + `void main() {
    float code = clamp(vPaint.a, 0.0, 0.999) * 4.0, kind = floor(code), open = code - kind, drawn; gBright = 0.0;
    vec3 c = decorate(vPaint.rgb, kind, drawn);
    // Skin is a little brighter lit than painted, as in src/player/toon.ts.
    if (kind < 0.5) { c *= mix(vec3(1.0), mix(vec3(1.14, 1.17, 1.19), vec3(1.24, 1.22, 1.24), step(0.76, open)), 1.0 - 0.7 * drawn) * mix(vec3(1.06, 0.99, 0.94), vec3(1.0), drawn); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c *= mix(0.88 / max(0.88, l), 1.0, drawn); }
    c /= max(1.0, max(c.r, max(c.g, c.b)));
    // Creases and hollows stay a little darker.
    c *= mix(vec3(1.0), kind < 0.5 ? vec3(0.95, 0.87, 0.85) : vec3(0.76, 0.74, 0.80), smoothstep(0.42, 0.08, open) * (1.0 - drawn));
    c = clamp(c * (1.0 + 0.4 * gBright), 0.0, 1.0);
    gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}` });
        const scene = new Scene(), copy = m.geometry.clone(); copy.deleteAttribute("skinIndex"); copy.deleteAttribute("skinWeight");
        const shape = new Mesh(copy, flat); shape.frustumCulled = false; scene.add(shape);
        let a = target(), b = target(); renderer.setRenderTarget(a); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
        // Colour runs over the edges, so that no seam shows.
        const grow = new Plain({ uniforms: { t: { value: null }, s: { value: 1 / size } }, blending: NoBlending, depthTest: false, vertexShader: "varying vec2 q;\nvoid main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: `uniform sampler2D t; uniform float s; varying vec2 q;
void main() { vec4 c = texture2D(t, q); if (c.a < 0.5) { vec4 sum = vec4(0.0); for (int x = -1; x <= 1; x++) { for (int y = -1; y <= 1; y++) { vec4 d = texture2D(t, q + vec2(float(x), float(y)) * s); sum += vec4(d.rgb, 1.0) * step(0.5, d.a); } } c = sum.a > 0.0 ? vec4(sum.rgb / sum.a, 1.0) : c; } gl_FragColor = c; }` });
        const page = new Scene(), quad = new Mesh(new PlaneGeometry(2, 2), grow); quad.frustumCulled = false; page.add(quad);
        for (let i = 0; i < 24; i++) { grow.uniforms.t.value = a.texture; renderer.setRenderTarget(b); renderer.clear(); renderer.render(page, camera); [a, b] = [b, a]; }
        const px = new Uint8Array(size * size * 4); renderer.readRenderTargetPixels(a, 0, 0, size, size, px); renderer.setRenderTarget(null); a.dispose(); b.dispose();
        const big = new OffscreenCanvas(size, size), image = new ImageData(size, size); for (let y = 0; y < size; y++) { image.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); } for (let i = 3; i < image.data.length; i += 4) { image.data[i] = 255; } big.getContext("2d").putImageData(image, 0, 0);
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = SIZE[m.name] * fine; const g = canvas.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(big, 0, 0, canvas.width, canvas.height); sheets[m.name] = canvas;
    }
    // What goes into the file: her meshes with one picture each, her bones, her clips.
    const outlines = []; root.traverse((o) => { if (o.name.endsWith(" outline")) { outlines.push(o); } }); outlines.forEach((o) => o.removeFromParent());
    const bones = [...new Set(meshes.flatMap((m) => m.skeleton.bones))], shared = meshes[0].skeleton;
    for (const m of meshes) {
        const map = new CanvasTexture(sheets[m.name]); map.colorSpace = SRGBColorSpace; map.name = name + "_" + m.name;
        m.material = new MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 }); m.material.name = name + "_" + m.name;
        const g = m.geometry, f = g.getAttribute("flat_"), uv = new Float32Array(f.count * 2); for (let i = 0; i < f.count; i++) { uv[i * 2] = f.getX(i); uv[i * 2 + 1] = 1 - f.getY(i); }
        // Her face is drawn live in the game (game/visage.gdshader): it needs each spot's place on the drawing in millimetres, its bare paint and how open it lies.
        // Her hair needs its strand, height and how it gives way in profile.
        if (m.name === "Face" || m.name === "Hair") {
            const U = g.getAttribute("uv"), C = g.getAttribute("color"), on = m.name === "Face", n = U.count, a = new Float32Array(n * 2), b = new Float32Array(n * 2), c = new Float32Array(n * 2), P = g.getAttribute("position");
            for (let i = 0; i < n; i++) { a[i * 2] = U.getX(i); a[i * 2 + 1] = on ? U.getY(i) - 1480 : U.getY(i); b[i * 2] = on ? C.getX(i) : Math.floor(C.getW(i)); b[i * 2 + 1] = on ? C.getY(i) : 0; c[i * 2] = on ? C.getZ(i) : 0; c[i * 2 + 1] = on ? C.getW(i) : 0; }
            g.setAttribute("uv1", new BufferAttribute(a, 2)); g.setAttribute("uv2", new BufferAttribute(b, 2)); g.setAttribute("uv3", new BufferAttribute(c, 2));
        }
        map.flipY = false; g.setAttribute("uv", new BufferAttribute(uv, 2)); g.deleteAttribute("flat_"); g.deleteAttribute("color");
        const N = g.getAttribute("normal"), n = new Float32Array(N.count * 3); for (let i = 0; i < N.count; i++) { const x = N.getX(i), y = N.getY(i), z = N.getZ(i), l = Math.hypot(x, y, z) || 1; n.set([x / l, y / l, z / l], i * 3); } g.setAttribute("normal", new BufferAttribute(n, 3));
// Each bone once to a point, and shares that come to exactly one.
        const W = g.getAttribute("skinWeight"), J = g.getAttribute("skinIndex"), w = new Float32Array(W.count * 4), joint = new (shared.bones.length > 255 ? Uint16Array : Uint8Array)(W.count * 4), get = (a, i, k) => a.getComponent(i, k);
        for (let i = 0; i < W.count; i++) {
            const sum = new Map(); for (let k = 0; k < 4; k++) { const x = get(W, i, k); if (x > 0.0005) { sum.set(get(J, i, k), (sum.get(get(J, i, k)) ?? 0) + x); } }
            const list = [...sum].sort((a, b) => b[1] - a[1]), total = list.reduce((t, x) => t + x[1], 0);
            list.forEach(([b, x], k) => { joint[i * 4 + k] = b; w[i * 4 + k] = x / total; });
            w[i * 4] = 1 - w[i * 4 + 1] - w[i * 4 + 2] - w[i * 4 + 3];
        }
        g.setAttribute("skinWeight", new BufferAttribute(w, 4)); g.setAttribute("skinIndex", new BufferAttribute(joint, 4));
        if (m.skeleton.bones.every((x, i) => x === shared.bones[i])) { m.bind(shared, m.bindMatrix); }
    }
    root.traverse((o) => { o.userData = {}; }); // working notes do not go into the file
    root.name = name; for (const c of clips) { c.name = c.name.replace("_Loop", ""); }
    const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips, onlyVisible: false });
    renderer.dispose(); renderer.forceContextLoss();
    return { glb, sheets, bones: bones.length };
}
