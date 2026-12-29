// @ts-nocheck
/**
 * What can be changed on a finished character without modelling her again: colours, ears, tail, head and height.
 * A colour slot has a reference: the colour it has on Suzu. Every paint made from that colour, lighter or darker, follows the new one.
 */
import { BufferAttribute, Color, SkinnedMesh, Vector4 } from "three";

/** name, words on screen, reference (linear light), swatches. */
export const SLOTS = {
    hair: ["Cheveux", [0.560, 0.150, 0.045], ["#c56c3a", "#2b2430", "#5a3423", "#e8c070", "#d9dbe6", "#3c5fa8", "#c14d7c", "#7a4fb0"]],
    inner: ["Dessous des cheveux", [0.760, 0.470, 0.260], ["#e2b68b", "#4a3a55", "#8c5a3c", "#f5e0a8", "#aeb6d6", "#6fb7e0", "#f08fb0", "#58c2a8"]],
    eyes: ["Yeux", [0.760, 0.255, 0.014], ["#e28a1f", "#3f8fd8", "#3fa566", "#8a55c8", "#c8323a", "#6b4630", "#8d96a8", "#2fb3ad"]],
    skin: ["Peau", [0.973, 0.716, 0.597], ["#fbdccb", "#ffe9dc", "#efc3a0", "#d9a077", "#b97a50", "#8d5636", "#6a3d27", "#4a2a1c"]],
    dress: ["Jupe et manches", [0.014, 0.212, 0.202], ["#1f7f7c", "#a32638", "#2f3f86", "#2b2b34", "#6b3f8f", "#3f7a3a", "#d98a2b", "#e6e2dc"]],
    blouse: ["Haut et doublure", [0.871, 0.791, 0.701], ["#f0e5d9", "#ffffff", "#2d2a36", "#c9d8e8", "#f3c9cf", "#d8c48c", "#7f2636", "#28505e"]],
    sash: ["Ceinture et rubans", [0.456, 0.032, 0.028], ["#b4322f", "#e0a63a", "#20202a", "#2d6fb0", "#f0ece4", "#7d3fa0", "#2f8a5b", "#e07aa0"]],
    trim: ["Galons", [0.745, 0.381, 0.042], ["#e0a63a", "#d9dde4", "#f6f1e6", "#a45a2a", "#1f1f26", "#c8323a", "#5cc0c8", "#e79ac0"]],
    under: ["Collant et gants", [0.047, 0.025, 0.044], ["#3d2c3b", "#17171c", "#f0ece6", "#5b2a34", "#2a3f63", "#6a6f7c", "#4a3a2a", "#284a3c"]],
    boots: ["Bottes", [0.195, 0.068, 0.030], ["#7a4a30", "#23202a", "#e8e2d8", "#8a2a2e", "#39507a", "#a87a48", "#565c66", "#3f5a3a"]],
    fur: ["Fourrure", [0.560, 0.150, 0.045], ["#c56c3a", "#2b2430", "#e9e6ec", "#8a8792", "#6a4028", "#e8c070", "#4f74b8", "#c14d7c"]],
    tip: ["Bout de la queue", [0.880, 0.720, 0.560], ["#f1dcc5", "#ffffff", "#2b2430", "#f2b8c6", "#b9d6ee", "#e0a63a", "#8a8792", "#c8323a"]],
};
export const plain = () => ({ name: "Suzu", colors: {}, ears: true, tail: true, mark: true, head: 1, height: 170 });

const LUM = [0.2126, 0.7152, 0.0722], lum = (c) => c[0] * LUM[0] + c[1] * LUM[1] + c[2] * LUM[2];
const toScreen = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
export const hexOf = (slot) => "#" + new Color().setRGB(...SLOTS[slot][1]).getHexString();
const linear = (hex) => new Color(hex).toArray();
/** The same rule here and in the shader: darker than the reference stays darker, lighter goes toward white. */
function tone(c, ref, to) {
    const L = lum(c) / lum(ref), g = lum(to), k = L < 1 ? L ** (1 - 0.45 * g) : 1, w = L < 1 ? 0 : 1 - Math.exp(-(L - 1) * 0.22);
    return to.map((v) => v * k * (1 - w) + w);
}
const f = (v) => v.toFixed(4), v3 = (a) => `vec3(${a.map(f).join(", ")})`, hex = (h) => `vec3(${[16, 8, 0].map((s) => (((h >> s) & 255) / 255).toFixed(4)).join(", ")})`;
const NAMES = Object.keys(SLOTS);
const HEAD_GLSL = `
uniform vec4 uTo[${NAMES.length}]; uniform vec3 uSkinBy; uniform float uMark;
vec3 toneOf(vec3 c, vec3 ref, vec4 to) {
    if (to.a < 0.5) { return c; }
    const vec3 W = vec3(0.2126, 0.7152, 0.0722); float L = dot(c, W) / dot(ref, W), g = dot(to.rgb, W);
    return L < 1.0 ? to.rgb * pow(max(L, 0.0), 1.0 - 0.45 * g) : mix(to.rgb, vec3(1.0), 1.0 - exp(-(L - 1.0) * 0.22));
}
/** For the face, whose paints are written as the screen shows them. */
vec3 toneS(vec3 c, vec3 ref, vec4 to) { return to.a < 0.5 ? c : pow(toneOf(pow(c, vec3(2.2)), ref, to), vec3(1.0 / 2.2)); }
`;
/** Paints written into each part's shader, and the slot each belongs to. */
const WRITTEN = {
    Hair: [["hair", ["vec3(0.560, 0.150, 0.045)", "vec3(0.470, 0.105, 0.032)", "vec3(0.300, 0.062, 0.026)", "vec3(0.860, 0.400, 0.170)", "vec3(0.060, 0.012, 0.009)"]], ["inner", ["vec3(0.760, 0.470, 0.260)", "vec3(0.420, 0.170, 0.085)", "vec3(0.200, 0.070, 0.035)"]]],
    Coat: [["trim", ["vec3(0.660, 0.350, 0.065)"]], ["dress", ["vec3(0.120, 0.420, 0.400)"]], ["tip", ["vec3(0.880, 0.720, 0.560)", "vec3(0.880, 0.700, 0.540)"]]],
    Torso: [["under", ["vec3(0.045, 0.024, 0.043)"]], ["dress", ["vec3(0.018, 0.180, 0.180)"]], ["trim", ["vec3(0.640, 0.330, 0.060)"]]],
    Legs: [],
    Face: [["eyes", [0xa24a16, 0x6e2a10, 0xe28a1f, 0xfbbd3c, 0xfff0a8, 0xffe27e, 0x7a2e0e, 0x4a1c0e, 0x2a0f0c, 0x2a100d, 0x6a2a12]], ["hair", [0x6b2c18]]],
};
/** Blush, lips and the shade of nose and ears go with the skin. */
const WARM = [0xf08a78, 0xefbfb8, 0xe9b7a9, 0xf0bfb5, 0xe2aba4, 0xe2a7a0, 0xc78f80];
/** Paints on the points themselves. */
const POINTS = {
    Torso: [["under", [0.047, 0.025, 0.044]], ["under", [0.045, 0.024, 0.043]], ["skin", [0.973, 0.716, 0.597]], ["blouse", [0.871, 0.791, 0.701]]],
    Legs: [["under", [0.044, 0.024, 0.042]], ["sash", [0.539, 0.044, 0.042]], ["boots", [0.195, 0.068, 0.030]], ["boots", [0.068, 0.025, 0.014]], ["boots", [0.091, 0.030, 0.014]], ["boots", [0.018, 0.007, 0.005]], ["trim", [0.578, 0.305, 0.050]], ["trim", [0.694, 0.371, 0.053]]],
    Coat: [["fur", [0.560, 0.150, 0.045]], ["dress", [0.014, 0.212, 0.202]], ["dress", [0.006, 0.089, 0.085]], ["sash", [0.456, 0.032, 0.028]], ["blouse", [0.815, 0.694, 0.552]], ["trim", [0.745, 0.381, 0.042]]],
};
const near = (c, r) => Math.abs(c[0] - r[0]) + Math.abs(c[1] - r[1]) + Math.abs(c[2] - r[2]) < 0.004;

/** Prepares a painted character once. The function it returns gives her a look, as often as wanted. `missing` lists paints not found in the shaders. */
export function wardrobe(root) {
    const parts = [], missing = [], to = NAMES.map(() => new Vector4(0, 0, 0, 0)), uniforms = { uTo: { value: to }, uSkinBy: { value: new Color(1, 1, 1) }, uMark: { value: 1 } };
    root.traverse((o) => { if (o instanceof SkinnedMesh && WRITTEN[o.name]) { parts.push(o); } });
    for (const m of parts) {
        const paint = m.material; let text = paint.fragmentShader;
        const swap = (from, by) => { if (!text.includes(from)) { missing.push(m.name + " " + from); } text = text.replaceAll(from, by); };
        for (const [slot, list] of WRITTEN[m.name]) { for (const c of list) { const own = typeof c === "number" ? hex(c) : c; swap(own, `${typeof c === "number" ? "toneS" : "toneOf"}(${own}, ${v3(SLOTS[slot][1])}, uTo[${NAMES.indexOf(slot)}])`); } }
        // Most of the boots and the tights is drawn on a picture: it takes the new colours too.
        if (m.name === "Legs") { swap("return mix(base, t.rgb, t.a);", `return mix(base, vArt.x < 0.0 || vArt.x > 2.0 ? t.rgb : vArt.x > 0.565 ? toneOf(t.rgb, ${v3(SLOTS.boots[1])}, uTo[${NAMES.indexOf("boots")}]) : toneOf(t.rgb, ${v3(SLOTS.under[1])}, uTo[${NAMES.indexOf("under")}]), t.a);`); }
        if (m.name === "Face") { for (const c of WARM) { swap(hex(c), `(${hex(c)} * uSkinBy)`); } swap("0.92 * cover(lashlet(p - vec2(0.0, 2.0 * aside)", "uMark * 0.92 * cover(lashlet(p - vec2(0.0, 2.0 * aside)"); }
        const at = text.indexOf("float gBright;") + 14; if (at < 14) { missing.push(m.name + " head"); }
        paint.fragmentShader = text.slice(0, at) + HEAD_GLSL + text.slice(at); Object.assign(paint.uniforms, uniforms); paint.needsUpdate = true;
        // Which slot each point belongs to: 255 for none.
        const g = m.geometry, C = g.getAttribute("color"), own = Float32Array.from(C.array), n = C.count, list = POINTS[m.name] ?? [], which = new Uint8Array(n).fill(255);
        if (list.length) { for (let i = 0; i < n; i++) { const c = [own[i * 4], own[i * 4 + 1], own[i * 4 + 2]], k = list.findIndex(([, r]) => near(c, r)); if (k >= 0) { which[i] = k; } } }
        m.userData.own = { color: own, which, list, index: g.index.array.slice() };
        g.setAttribute("color", new BufferAttribute(Float32Array.from(own), 4));
    }
    const head = root.getObjectByName("Head"), size = head.scale.x;
    const wear = (look) => {
        NAMES.forEach((n, i) => { const h = look.colors[n]; if (h) { to[i].set(...linear(h), 1); } else { to[i].set(0, 0, 0, 0); } });
        const by = look.colors.skin ? linear(look.colors.skin).map((v, i) => v / SLOTS.skin[1][i]) : [1, 1, 1];
        uniforms.uSkinBy.value.setRGB(...by.map((v) => Math.max(0, v) ** (1 / 2.2))); uniforms.uMark.value = look.mark ? 1 : 0;
        for (const m of parts) {
            const g = m.geometry, { color, which, list, index } = m.userData.own, C = g.getAttribute("color"), a = C.array, n = C.count;
            const made = list.map(([slot, c]) => { const h = look.colors[slot]; return !h ? c : slot === "skin" ? c.map((v, i) => Math.min(1, v * by[i])) : tone(c, SLOTS[slot][1], linear(h)); });
            const face = m.name === "Face";
            for (let i = 0; i < n; i++) { const k = which[i]; for (let j = 0; j < 3; j++) { a[i * 4 + j] = face ? color[i * 4 + j] * by[j] : k === 255 ? color[i * 4 + j] : look.colors[list[k][0]] ? made[k][j] : color[i * 4 + j]; } }
            C.needsUpdate = true;
            if (m.name === "Coat") {
                const uv = g.getAttribute("uv").array, off = (i) => { const s = uv[i * 2] < 0 ? -1 : Math.floor(uv[i * 2] / 10); return s === 3 && !look.tail || s === 4 && !look.ears; }, keep = [];
                for (let t = 0; t < index.length; t += 3) { if (!off(index[t])) { keep.push(index[t], index[t + 1], index[t + 2]); } }
                g.setIndex(new BufferAttribute(Uint32Array.from(keep), 1));
            }
        }
        head.scale.setScalar(size * look.head);
    };
    return { wear, missing, parts };
}

/** For the file: her height goes into every measure, so that a game gets a model of the right size with no scale left on it. */
export function resize(root, clips, k) {
    if (Math.abs(k - 1) < 1e-4) { return; }
    const done = new Set();
    root.traverse((o) => {
        if (o !== root) { o.position.multiplyScalar(k); }
        if (o instanceof SkinnedMesh && !done.has(o.geometry)) { done.add(o.geometry); const P = o.geometry.getAttribute("position"); for (let i = 0; i < P.array.length; i++) { P.array[i] *= k; } P.needsUpdate = true; }
        if (o instanceof SkinnedMesh && !done.has(o.skeleton)) { done.add(o.skeleton); for (const m of o.skeleton.boneInverses) { m.elements[12] *= k; m.elements[13] *= k; m.elements[14] *= k; } }
    });
    for (const c of clips) { for (const t of c.tracks) { if (t.name.endsWith(".position")) { t.values = t.values.map((v) => v * k); } } }
    root.updateMatrixWorld(true);
}
