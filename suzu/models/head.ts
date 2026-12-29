import { Color, Vector3 } from "three";
import { task } from "clay";
import { SKIN, tone } from "../src/player/toon";
import { Field, carve } from "./form";
import { attach, on, quick, toward } from "./kit";
import { Rig } from "./rig";
import { Sculpt, clamp, mix, smoothstep } from "./sculpt";

/** Her head without hair. Her features are drawn on it by src/player/face.ts. */

/** The head is described at the heights it was first drawn at, chin at 1.405 m. It stands this much higher. The head bone then enlarges it (`HEAD` in rig.ts). */
export const LIFT = 0.038;
/** Skin round nose and mouth, and the warmer cheeks and temples. The shader brightens both by a fifth. */
const PALE = new Color(0xe8d3c5), ROSY = new Color(0xe5cec1);

// Her head, chin to crown: height, half width, face, back of the head, where it is widest from front to back, and how boxy the front half is (2 is an
// ellipse). Measured from the turnaround. Jaw and chin are the drawn line; the cranium lies 14 mm or more inside the outside of the drawn hair. Across the
// eyes the face is almost a flat plane that turns away at the temples, as faces are drawn, so that the far eye keeps its width when she turns.
const SKULL = [
    [1.4050, 0.0013, 0.0663, 0.0636, 0.0650, 2.00], [1.4058, 0.0040, 0.0679, 0.0614, 0.0645, 2.00], [1.4071, 0.0068, 0.0699, 0.0574, 0.0628, 2.05],
    [1.4089, 0.0098, 0.0715, 0.0520, 0.0583, 2.10], [1.4116, 0.0145, 0.0723, 0.0440, 0.0520, 2.20], [1.4143, 0.0187, 0.0731, 0.0360, 0.0467, 2.30],
    [1.4169, 0.0229, 0.0739, 0.0270, 0.0431, 2.40], [1.4205, 0.0283, 0.0751, 0.0154, 0.0395, 2.55], [1.4241, 0.0330, 0.0760, 0.0047, 0.0369, 2.70],
    [1.4294, 0.0396, 0.0772, -0.0096, 0.0333, 2.95], [1.4357, 0.0454, 0.0782, -0.0239, 0.0288, 3.30], [1.4437, 0.0508, 0.0795, -0.0390, 0.0230, 3.70],
    [1.4535, 0.0552, 0.0813, -0.0551, 0.0145, 4.20], [1.4669, 0.0597, 0.0831, -0.0703, 0.0020, 4.90], [1.4830, 0.0636, 0.0830, -0.0801, -0.0069, 5.80],
    [1.4937, 0.0654, 0.0835, -0.0832, -0.0096, 6.00], [1.5071, 0.0674, 0.0853, -0.0850, -0.0114, 5.50], [1.5250, 0.0692, 0.0871, -0.0859, -0.0114, 4.20],
    [1.5428, 0.0696, 0.0865, -0.0846, -0.0105, 3.20], [1.5607, 0.0679, 0.0824, -0.0797, -0.0087, 2.70], [1.5785, 0.0629, 0.0744, -0.0721, -0.0069, 2.40],
    [1.5919, 0.0563, 0.0645, -0.0627, -0.0051, 2.20], [1.6026, 0.0478, 0.0529, -0.0520, -0.0033, 2.10], [1.6116, 0.0371, 0.0391, -0.0390, -0.0024, 2.00],
    [1.6169, 0.0259, 0.0270, -0.0274, -0.0020, 2.00], [1.6192, 0.0170, 0.0177, -0.0185, -0.0015, 2.00], [1.6201, 0.0094, 0.0092, -0.0114, -0.0015, 2.00],
    [1.6205, 0.0027, 0.0020, -0.0051, -0.0015, 2.00],
];
const temple = quick(SKULL, 1), brow = quick(SKULL, 2), behind = quick(SKULL, 3), middle = quick(SKULL, 4), boxy = quick(SKULL, 5);
const LOWEST = SKULL[0][0], HIGHEST = SKULL[SKULL.length - 1][0];
// Her profile from under the lower lip to the bridge of the nose, height and how far forward, traced from the side drawing; and how wide nose and lips are there.
const PROFILE = [
    [1.4223, 0.0756, 0.0130], [1.4241, 0.0770, 0.0135], [1.4259, 0.0786, 0.0140], [1.4276, 0.0805, 0.0145], [1.4294, 0.0816, 0.0150], [1.4312, 0.0819, 0.0150],
    [1.4330, 0.0819, 0.0150], [1.4343, 0.0820, 0.0150], [1.4351, 0.0831, 0.0150], [1.4366, 0.0848, 0.0145], [1.4384, 0.0868, 0.0140], [1.4398, 0.0880, 0.0135],
    [1.4410, 0.0879, 0.0130], [1.4428, 0.0876, 0.0125], [1.4446, 0.0878, 0.0120], [1.4473, 0.0889, 0.0110], [1.4500, 0.0909, 0.0105], [1.4526, 0.0934, 0.0102],
    [1.4553, 0.0958, 0.0102], [1.4580, 0.0975, 0.0100], [1.4598, 0.0986, 0.0098], [1.4609, 0.0991, 0.0096], [1.4621, 0.0985, 0.0094], [1.4634, 0.0966, 0.0092],
    [1.4660, 0.0936, 0.0089], [1.4687, 0.0909, 0.0086], [1.4714, 0.0886, 0.0083], [1.4741, 0.0866, 0.0080], [1.4776, 0.0847, 0.0076], [1.4812, 0.0835, 0.0073],
    [1.4839, 0.0830, 0.0070],
];
const profile = quick(PROFILE, 1), breadth = quick(PROFILE, 2);
/** How far nose and lips stand out from the plain egg of her face. */
export function snout(ax: number, y: number): number {
    if (y < PROFILE[0][0] || y > PROFILE[PROFILE.length - 1][0]) { return 0; }
    const q = ax / breadth(y);
    return q >= 1 ? 0 : Math.max(0, profile(y) - brow(y)) * (1 - q * q) * (1 - q * q);
}

/** Shade lies under her jaw as in the side drawing: below this height, for each place from the back to the front. */
const shaded = quick([
    [-0.0542, 1.4580], [-0.0185, 1.4562], [-0.0051, 1.4535], [0.0038, 1.4473], [0.0127, 1.4401], [0.0217, 1.4321], [0.0261, 1.4276], [0.0306, 1.4232], [0.0351, 1.4196], [0.0404, 1.4156], [0.0458, 1.4126], [0.0494, 1.4112], [0.0529, 1.4080], [0.0565, 1.4009], [0.0797, 1.3777]
], 1);

/** The middle of her ear: out, up, forward. */
const EAR = new Vector3(0.0725, 1.4848, -0.0176);
/** Her ears lean back as they rise, and stand off from the head toward the back. */
const EAR_LEAN = 0.24, EAR_FLARE = 0.55, EAR_TILT = 0.10;
/** In the head's own heights: `LIFT` below where it stands. */
const bare: Field = (x, y, depth) => {
    const z = depth > 0.03 ? depth - snout(Math.abs(x), y) * smoothstep(0.03, 0.05, depth) : depth;
    const yy = clamp(y, LOWEST, HIGHEST), ax = Math.abs(x), w = temple(yy), z0 = middle(yy), q = z - z0, d = q > 0 ? brow(yy) - z0 : z0 - behind(yy);
    const e = q > 0 ? boxy(yy) : 2, a = ax / w, b = Math.abs(q) / d, l = Math.pow(Math.pow(a, e) + Math.pow(b, e), 1 / e);
    let out = -Math.min(w, d);
    if (l > 1e-4) { out = (l - 1) / Math.max(1e-6, Math.pow(l, 1 - e) * Math.hypot(Math.pow(a, e - 1) / w, Math.pow(b, e - 1) / d)); }
    if (y !== yy) { const o = Math.max(0, out); out = Math.sqrt(o * o + (y - yy) * (y - yy)); }
    return out;
};
const egg: Field = bare;

/** Her head where it stands in the bound pose, before the head bone enlarges it. Hair is laid over this. */
export const skull: Field = (x, y, z) => egg(x, y - LIFT, z);

export async function buildHead(rig: Rig, face: Sculpt): Promise<void> {
    const j = (name: string): number => { const k = rig.id.get(name); if (k === undefined) { throw new Error("no joint " + name); } return k; }, n = new Vector3();
    const HEART = new Vector3(0, 1.480, -0.060);
    const plain = await carve(bare, new Vector3(-0.10, 1.39, -0.12), new Vector3(0.10, 1.635, 0.11), 0.0026);
    const mask = plain; // Suzu hears with the ears of fox.ts.
    for (let i = 1; i < mask.position.length; i += 3) { mask.position[i] += LIFT; }
    attach(face, mask, PALE, on(j("Head")), (p) => {
        // Heights as the head was drawn. They are what the face shader measures in.
        const y = p.y - LIFT, ax = Math.abs(p.x);
        const front = smoothstep(0.010, 0.040, p.z), eared = p.u === 1;
        // Faces are lit kindly: this tone is lit from wherever it is seen. A little less of it is the shade under the jaw, whose edge the face shader cuts
        // where it is half way. Round the root of her ear a little more of it keeps the outline off (`ink` in toon.ts).
        const rooted = false;
        p.a = tone(SKIN, rooted ? 0.87 : eared ? 0.80 : 0.80 - 0.03 * clamp(0.5 + 125 * (shaded(p.z) - y), 0, 1));
        toward(p, ROSY, eared ? 0.5 : Math.max(1 - front, smoothstep(0.15, 1.10, Math.hypot(ax / 0.060, (y - 1.450) / 0.070))));
        // Her features are drawn flat from the front, in millimetres. The back of her head lies far above or below them.
        p.u = p.x * 1000;
        p.v = p.z < 0 ? (y < 1.45 ? 0 : 3000) : y * 1000;
        if (eared) {
            // Her ear is drawn flat from the side, in millimetres forward of its middle, from 300 up. The side toward her head goes on past the rim, where nothing is drawn.
            const across = (p.z - EAR.z) * 1000, outside = p.nx * Math.sign(p.x) + EAR_FLARE * p.nz > 0;
            p.u = 300 + (outside ? across : -45 - across);
            p.v = y * 1000;
        }
        // Light sweeps over a face as over an egg, not over every hollow.
        n.set(p.x, y, p.z).sub(HEART).normalize();
        // Not the hollow under the chin.
        const k = 0.90 * front * smoothstep(-0.92, -0.55, p.ny);
        n.set(mix(p.nx, n.x, k), mix(p.ny, n.y, k), mix(p.nz, n.z, k)).normalize();
        p.nx = n.x; p.ny = n.y; p.nz = n.z;
    });
    await task.wait();
}

/** How far the shade of her hair reaches past it on her skin, and the squares it is worked out on, in metres. */
const REACH = 0.0040, SQUARE = 0.0008;

/** The hair in front of her face throws a clear shade beside it, as drawn round the locks of the fringe. Call it when both are built. */
export async function shadeFace(face: Sculpt, hair: Sculpt): Promise<void> {
    // The hair seen from the front: how far forward it comes over each square.
    const left = -0.09, low = 1.440 + LIFT, wide = 226, high = 210, ahead = new Float32Array(wide * high).fill(-1), at = hair.position, index = hair.index;
    for (let t = 0; t < index.length; t += 3) {
        if (t % 30000 === 0) { await task.wait(); }
        const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ax = (at[a] - left) / SQUARE, ay = (at[a + 1] - low) / SQUARE;
        const ux = (at[b] - left) / SQUARE - ax, uy = (at[b + 1] - low) / SQUARE - ay, vx = (at[c] - left) / SQUARE - ax, vy = (at[c + 1] - low) / SQUARE - ay, area = ux * vy - uy * vx;
        if (Math.abs(area) < 1e-6) { continue; }
        const x1 = Math.min(wide - 1, Math.floor(ax + Math.max(0, ux, vx))), y1 = Math.min(high - 1, Math.floor(ay + Math.max(0, uy, vy)));
        for (let y = Math.max(0, Math.ceil(ay + Math.min(0, uy, vy))); y <= y1; y++) {
            for (let x = Math.max(0, Math.ceil(ax + Math.min(0, ux, vx))); x <= x1; x++) {
                const p = ((x - ax) * vy - (y - ay) * vx) / area, q = (ux * (y - ay) - uy * (x - ax)) / area;
                if (p >= 0 && q >= 0 && p + q <= 1) { ahead[y * wide + x] = Math.max(ahead[y * wide + x], at[a + 2] + (at[b + 2] - at[a + 2]) * p + (at[c + 2] - at[a + 2]) * q); }
            }
        }
    }
    const skin = face.position, far = Math.ceil(2 * REACH / SQUARE);
    for (let i = 0; i < face.alpha.length; i++) {
        if (i % 3000 === 0) { await task.wait(); }
        const x = (skin[i * 3] - left) / SQUARE, y = (skin[i * 3 + 1] - low) / SQUARE, z = skin[i * 3 + 2], open = face.alpha[i] * 4;
        if (z < 0.044 || y < 0 || y > high || open > 0.801) { continue; }
        let near = 2 * REACH / SQUARE;
        for (let v = Math.max(0, Math.floor(y) - far); v <= Math.min(high - 1, y + far); v++) {
            for (let u = Math.max(0, Math.floor(x) - far); u <= Math.min(wide - 1, x + far); u++) { if (ahead[v * wide + u] > z) { near = Math.min(near, Math.hypot(u - x, v - y)); } }
        }
        // Half way where the shade ends. None on her temples and the sides of her cheeks: seen from the side they lie open.
        face.alpha[i] = Math.min(open, 0.80 - 0.03 * (1 - near * SQUARE / (2 * REACH)) * smoothstep(0.044, 0.056, z) * smoothstep(0.060, 0.054, Math.abs(skin[i * 3]))) / 4;
    }
}
