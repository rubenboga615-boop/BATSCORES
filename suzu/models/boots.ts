import { Color, Vector2, Vector3 } from "three";
import { task } from "clay";
import * as s from "clay/modeling";
import { GEAR } from "../src/player/toon";
import { Field, facing, melt, shell } from "./form";
import { Hang, attach, plain, quick } from "./kit";
import { Rig } from "./rig";
import { Sculpt, Stamp, clamp, mix, smoothstep, stamp } from "./sculpt";
import { Skin, cord, even, flat, laidOn, mirrored, reach, slab, sliced, sloped, slowly } from "./wrap";

/** Her lace-up boots. Everything is built for the left foot, in her own axes, and mirrored for the right one. */

const LEATHER = new Color(0x7a4a30), TRIM = new Color(0xc8963f), TONGUE = new Color(0x55301f), LACE = new Color(0xc23b3a), SOLE = new Color(0x4a2c20), DARK = new Color(0x24130f), TAB = new Color(0xd9a441), EYE = new Color(0x7a7f8c);

// Height, middle, half width, front, back of the shaft. The bulge at 0.163 is where the leather folds over the ankle.
const SHAFT = [
    [0.060, 0.0650, 0.0325, 0.0400, -0.0620], [0.080, 0.0650, 0.0322, 0.0400, -0.0605], [0.100, 0.0650, 0.0318, 0.0360, -0.0568], [0.120, 0.0652, 0.0310, 0.0300, -0.0510], [0.138, 0.0653, 0.0300, 0.0240, -0.0483],
    [0.150, 0.0655, 0.0304, 0.0202, -0.0484], [0.163, 0.0658, 0.0316, 0.0176, -0.0500], [0.176, 0.0662, 0.0316, 0.0160, -0.0498], [0.190, 0.0668, 0.0319, 0.0156, -0.0508], [0.208, 0.0679, 0.0321, 0.0150, -0.0518],
    [0.227, 0.0694, 0.0329, 0.0152, -0.0530], [0.248, 0.0710, 0.0344, 0.0162, -0.0550], [0.278, 0.0735, 0.0371, 0.0184, -0.0590], [0.307, 0.0757, 0.0404, 0.0212, -0.0630], [0.337, 0.0772, 0.0443, 0.0246, -0.0656],
    [0.367, 0.0782, 0.0474, 0.0278, -0.0662], [0.395, 0.0788, 0.0492, 0.0308, -0.0660],
];
// How far ahead of the ankle, middle, half width and top of the foot.
const FOOT = [
    [-0.020, 0.0650, 0.0300, 0.1150], [0.000, 0.0652, 0.0318, 0.1350], [0.020, 0.0655, 0.0330, 0.1380], [0.030, 0.0658, 0.0340, 0.1280], [0.040, 0.0662, 0.0355, 0.1130], [0.050, 0.0668, 0.0380, 0.1010], [0.062, 0.0674, 0.0405, 0.0900],
    [0.072, 0.0678, 0.0420, 0.0815], [0.085, 0.0682, 0.0428, 0.0730], [0.100, 0.0684, 0.0418, 0.0668], [0.114, 0.0684, 0.0380, 0.0605], [0.125, 0.0684, 0.0322, 0.0552], [0.133, 0.0684, 0.0245, 0.0498], [0.139, 0.0684, 0.0135, 0.0420], [0.1414, 0.0684, 0.0030, 0.0350],
];
const middle = even(SHAFT, 1, 0.008), wide = even(SHAFT, 2, 0.006), front = even(SHAFT, 3, 0.008), back = even(SHAFT, 4, 0.006), footMiddle = even(FOOT, 1, 0.006), footWide = even(FOOT, 2, 0.005), footTop = even(FOOT, 3, 0.006);
// How far ahead of the ankle, height where the upper meets the sole there.
const SEAT = [[-0.070, 0.0460], [-0.045, 0.0440], [-0.020, 0.0410], [0.008, 0.0365], [0.030, 0.0285], [0.055, 0.0215], [0.085, 0.0190], [0.112, 0.0200], [0.132, 0.0232], [0.150, 0.0300]];
const seat = quick(SEAT, 1);
/** Height at which the foot is widest, and how far ahead of the ankle it ends. */
const WELT = 0.024, TOE = 0.1414;

/** Folds that run aslant round the ankle, in metres outward. `c` is 1 in front and -1 behind. */
function folds(y: number, c: number, w: number): number {
    const line = (at: number, soft: number): number => Math.exp(-((y - at) * (y - at)) / (soft * soft)), side = 0.35 + 0.65 * Math.abs(w);
    return 0.0012 * side * line(0.166 + 0.006 * c, 0.0060) - 0.0020 * side * line(0.153 + 0.001 * c, 0.0050) + 0.0016 * (c < 0 ? 1 : 0.3) * line(0.143 - 0.010 * c, 0.0055) - 0.0010 * line(0.132 - 0.012 * c, 0.0055);
}

const shaft: Field = (x, y, z) => {
    const f = front(y), b = back(y), d = (f - b) / 2, w = wide(y), p = (x - middle(y)) / w, q = (z - (f + b) / 2) / d, l = Math.sqrt(p * p + q * q), g = Math.sqrt(p * p / (w * w) + q * q / (d * d));
    return (g < 1e-6 ? -w : l * (l - 1) / g) - (y > 0.11 && y < 0.20 ? folds(y, q / Math.max(0.001, l), p / Math.max(0.001, l)) : 0);
};
const foot: Field = (x, y, z) => {
    const zz = clamp(z, -0.020, TOE), w = footWide(zz), h = y > WELT ? footTop(zz) - WELT : 0.014, p = Math.abs(x - footMiddle(zz)) / w, q = Math.abs(y - WELT) / h, e = 2.3;
    const l = Math.pow(Math.pow(p, e) + Math.pow(q, e), 1 / e), gap = (l - 1) * Math.min(w, h);
    return z === zz ? gap : Math.hypot(Math.max(0, gap), z - zz) + Math.min(0, gap);
};
/** The leather upper as a solid. */
export const upper: Field = (x, y, z) => Math.max(y > 0.20 ? shaft(x, y, z) : melt(shaft(x, y, z), foot(x, y, z), 0.022), seat(clamp(z, -0.07, 0.15)) - 0.004 - y);

/** The front of the shaft at a height, `x` metres outward from its middle. */
function fore(x: number, y: number, out: number): Vector3 { return reach(upper, new Vector3(middle(y) + x, y, -0.015), new Vector3(0, 0, 1), out); }

/* ---------- the leather, ring by ring ---------- */

/** The rings of the foot turn about this point ahead of the ankle, from level to upright, and then walk on to the toe. */
const TURN = new Vector3(0, 0.150, 0.060), FAN = 0.115, SHAFT_LONG = 0.245;
export const LONG = SHAFT_LONG + FAN + TOE - 0.060;
/** Top of the shaft on the sheet, and how low the open part of the shaft reaches. */
const RIM = 0.395, OPEN = 0.160;

/** How far from the turning point the middle of a ring lies. Kept, since every point of the ring asks for it. */
const cores = new Map<number, number>();
function core(d: number, x: number, y0: number, z0: number, dy: number, dz: number): number {
    let m = cores.get(d);
    if (m === undefined) {
        let near = 0, last = 0;
        for (let r = 0.004; r < 0.21; r += 0.004) { if (upper(x, y0 + dy * r, z0 + dz * r) < 0) { if (near === 0) { near = r; } last = r; } }
        m = (near + last) / 2;
        cores.set(d, m);
    }
    return m;
}

/** A point of the upper: `a` runs round it, 0 in front or on top and turning outward, `d` metres from the rim to the toe. */
function leather(a: number, d: number): Vector3 {
    const c = Math.cos(a), w = Math.sin(a);
    if (d <= SHAFT_LONG) { const y = RIM - d; return reach(upper, new Vector3(middle(y), y, (front(y) + back(y)) / 2), new Vector3(w, 0, c)); }
    const t = Math.min(1, (d - SHAFT_LONG) / FAN) * Math.PI / 2, far = Math.max(0, d - SHAFT_LONG - FAN), z0 = TURN.z + far, y0 = TURN.y, dy = -Math.sin(t), dz = -Math.cos(t);
    // The middle of the leather in this ring.
    const x = d > SHAFT_LONG + FAN * 0.5 ? footMiddle(clamp(z0 + dz * 0.07, -0.02, TOE)) : 0.0653;
    const m = core(d, x, y0, z0, dy, dz);
    return reach(upper, new Vector3(x, y0 + dy * m, z0 + dz * m), new Vector3(w, -dy * c, -dz * c));
}

/** Where the boots lie on the sheet: round from -pi to pi across, from the rim to the toe down it. */
const SHEET = 2048;
function place(a: number, d: number): [number, number] { return [(1184 + (a / (Math.PI * 2) + 0.5) * 832) / SHEET, 1 - d / LONG * 1260 / SHEET]; }

/** Half the gap between the two flaps. */
function gap(y: number): number { return mix(0.0012, 0.0068, smoothstep(OPEN, OPEN + 0.030, y)); }
/** Height of the shaft's edge, rounded off toward the opening, `far` metres from it. */
function edge(a: number, far: number): number { const k = 1 - Math.min(1, far / 0.024); return mix(0.3735, 0.3820, smoothstep(0.35, 1.4, Math.abs(a))) - 0.034 * (1 - Math.sqrt(1 - k * k)); }

async function shaftHalf(side: number): Promise<Stamp> {
    const NU = 24, NV = 16, uv: number[] = [];
    const m = await slowly(NU, NV, (u, v) => {
        const start = Math.asin(gap(0.30) / wide(0.34)), way = start + (Math.PI - start) * Math.pow(u, 1.5), top = edge(way, (way - start) * 0.044), y = mix(top, OPEN - 0.006, v);
        const first = Math.asin(gap(y) / wide(y)), a = side * (first + (Math.PI - first) * Math.pow(u, 1.5)), p = leather(a, RIM - y);
        const [s0, t0] = place(a, RIM - y); uv.push(s0, t0);
        return p;
    });
    m.uv = uv;
    return facing(sloped(m, upper));
}

async function lower(): Promise<Stamp> {
    const at: number[] = [], uv: number[] = [], NU = 40;
    for (let i = 0; i <= 3; i++) { at.push(mix(RIM - OPEN - 0.004, SHAFT_LONG, i / 3)); }
    for (let i = 1; i <= 15; i++) { at.push(SHAFT_LONG + FAN * i / 15); }
    for (let i = 1; i <= 11; i++) { at.push(SHAFT_LONG + FAN + (TOE - 0.0605) * Math.sin(i / 11 * Math.PI / 2)); }
    at.push(LONG);
    const m = await slowly(NU, at.length - 1, (u, v) => {
        const a = (u * 2 - 1) * Math.PI, d = at[Math.round(v * (at.length - 1))], [s0, t0] = place(a, d);
        uv.push(s0, t0);
        return d === LONG ? new Vector3(footMiddle(TOE), 0.030, TOE) : leather(a, d);
    });
    m.uv = uv;
    return facing(sloped(m, upper));
}

/** A dark strip inside the edge, so that nobody sees behind the leather. */
async function lining(): Promise<Stamp> {
    return facing(await slowly(40, 2, (u, v) => {
        const start = 0.45, a = mix(start, Math.PI * 2 - start, u), w = a > Math.PI ? Math.PI * 2 - a : a, y = edge(w, 0.024) - 0.012 * v;
        return reach(upper, new Vector3(middle(y), y, (front(y) + back(y)) / 2), new Vector3(Math.sin(a), 0, Math.cos(a)), -0.0006 - 0.0022 * v);
    }));
}

/** Half the width of the opening at a height, with the rounded corners of the flaps. */
function opening(y: number): number { return gap(y) + 0.0225 * Math.pow(smoothstep(0.334, 0.378, y), 1.4); }

/** The tongue lies under the flaps, swells out between them and leans forward where it stands up past the edge. */
function tongue(): Stamp {
    const TOP = 0.3925;
    return shell(14, 16, (u, v) => {
        const across = 1 - u * 2, corner = Math.pow(Math.abs(across), 6), y = mix(TOP - 0.009 * corner, OPEN - 0.008, v), half = mix(0.0120, 0.0292, smoothstep(0.17, 0.37, y)), x = across * half;
        const free = smoothstep(0.3715, 0.383, y), swell = 0.0090 * smoothstep(0.315, 0.378, y) * Math.max(free * (1 - 0.35 * across * across), Math.max(0, 1 - Math.pow(x / (opening(y) * 1.05), 2)));
        const p = fore(x, Math.min(y, 0.385), 0);
        p.y = y; p.z += swell - 0.0022 * (1 - free) + 0.12 * Math.max(0, y - 0.380);
        return p;
    }, 0.0024);
}

/* ---------- soles, laces and small parts ---------- */

async function soles(): Promise<{ sole: Stamp; heel: Stamp }> {
    // Seen from above: toe to heel down the outside, and back up the inside.
    const plan = [[0.0684, 0.1455], [0.0840, 0.1424], [0.0985, 0.1330], [0.1090, 0.1170], [0.1142, 0.0950], [0.1144, 0.0700], [0.1112, 0.0450], [0.1076, 0.0200], [0.1052, -0.0050], [0.1030, -0.0300], [0.0968, -0.0500], [0.0835, -0.0625], [0.0650, -0.0660],
        [0.0465, -0.0625], [0.0332, -0.0500], [0.0270, -0.0300], [0.0254, -0.0050], [0.0238, 0.0200], [0.0230, 0.0450], [0.0230, 0.0700], [0.0236, 0.0950], [0.0285, 0.1170], [0.0385, 0.1330], [0.0530, 0.1424]];
    // The modeller's -Y is her front.
    s.detail(8);
    const outline = s.spline(plan.map((p: number[]) => new Vector3(p[0], -p[1], 0)), true);
    if (!(outline instanceof s.Profile)) { throw new Error("the sole needs a closed outline"); }
    // Seen from her left side: how far ahead, how high.
    const cutBy = (name: string, side: number[][]): s.Part => {
        const block = s.extrude(name + "side", s.poly(side.map((p: number[]) => new Vector2(-p[0], p[1]))), 0.20);
        // Stand the side view up and carry it across the foot.
        return s.at(block, { rx: 90, rz: 90, x: -0.03 });
    };
    const tread = (at: number): number[][] => [[at + 0.0034, 0], [at + 0.0020, 0.0052], [at - 0.0020, 0.0052], [at - 0.0034, 0]];
    const soleSide = [...SEAT.slice().reverse(), [-0.070, 0.0290], [-0.006, 0.0270], [0.012, 0.0190], [0.028, 0.0070], [0.040, 0],
        ...tread(0.0530).reverse(), ...tread(0.0720).reverse(), ...tread(0.0910).reverse(), [0.104, 0.0006], [0.122, 0.0042], [0.150, 0.0150]];
    const heelSide = [[0.0010, 0.0320], [-0.0035, 0], [-0.0580, 0], [-0.0700, 0.0040], [-0.0700, 0.0330]];
    // Cut aslant round the ground, so that it does not look like a box from the front.
    const block = s.chamfer(s.extrude("sole", outline, 0.06), 0.0055, "bottom"), under = s.chamfer(s.extrude("heel", s.offset(outline, -0.0010), 0.06), 0.0020, "bottom");
    await task.wait();
    const sole = s.intersect(block, cutBy("sole", soleSide)), heel = s.intersect(under, cutBy("heel", heelSide));
    s.detail(0);
    await task.wait();
    return { sole: stamp(sole), heel: stamp(heel) };
}

/** Lies on the front of the boot: `x` outward from its middle, `y` height. */
const onFront: Skin = (x, y) => {
    const at = fore(x, y, 0), m: Stamp = { position: [at.x, at.y, at.z], normal: [0, 0, 1], uv: [], index: [] };
    sloped(m, upper);
    return { at, out: new Vector3(m.normal[0], m.normal[1], m.normal[2]) };
};
/** Lies on top of the foot: `x` outward from its middle, `y` metres ahead of the ankle. */
const onTop: Skin = (x, y) => {
    const at = reach(upper, new Vector3(footMiddle(y) + x, WELT, y), new Vector3(0, 1, 0)), m: Stamp = { position: [at.x, at.y, at.z], normal: [0, 1, 0], uv: [], index: [] };
    sloped(m, upper);
    return { at, out: new Vector3(m.normal[0], m.normal[1], m.normal[2]) };
};

/** Heights of the eyelets, and how far out from the middle they sit. */
const EYES = [[0.3375, 0.0183], [0.2900, 0.0178], [0.2420, 0.0168], [0.1925, 0.0157]];

function laces(): Stamp[] {
    const out: Stamp[] = [];
    EYES.forEach((eye: number[], i: number) => {
        const [y, x] = eye, last = i === EYES.length - 1;
        for (const side of [1, -1]) {
            // One lace runs over the other. Each comes up through its eyelet and dives under the flap across from it.
            const over = side === 1 ? 0.0052 : 0.0014, way: number[][] = last
                ? [[1, 0, -0.0010], [0.86, 0.0035, 0.0030], [0.40, 0.0170, over], [0, 0.0285, over], [-0.45, 0.0410, over * 0.75], [-0.95, 0.0545, 0.0016], [-1.12, 0.0600, -0.0010]]
                : [[1, 0, -0.0010], [0.84, 0.0035, 0.0032], [0.40, 0.0150, over + 0.0006], [0, 0.0245, over], [-0.28, 0.0315, 0.0022], [-0.46, 0.0365, -0.0024]];
            out.push(cord(`lace${i}${side}`, way.map((p: number[]) => { const h = y - p[1]; return fore(side * p[0] * x, h, p[2]); }), 0.0062));
        }
    });
    return out;
}

function eyelets(): Stamp[] {
    const out: Stamp[] = [];
    EYES.forEach((eye: number[], i: number) => { for (const side of [1, -1]) { out.push(laidOn(flat(s.at(s.torus(`eye${i}${side}`, 0.0078, 0.0026), { x: side * eye[1], y: eye[0], z: -0.0010 })), onFront)); } });
    return out;
}
/** The piped edge: up one flap, round the top and down the other. */
function piping(): Stamp {
    const points: Vector3[] = [], start = Math.asin(gap(0.30) / wide(0.34)), half: number[][] = [];
    for (let i = 0; i <= 7; i++) { half.push([start, mix(OPEN + 0.004, 0.334, i / 7)]); }
    for (const far of [0.0012, 0.0045, 0.0100, 0.0175, 0.0260]) { const a = start + far / 0.044; half.push([a, edge(a, far)]); }
    for (let i = 1; i <= 9; i++) { const a = mix(start + 0.026 / 0.044, Math.PI, i / 9.5); half.push([a, edge(a, 1)]); }
    const put = (h: number[], side: number): void => {
        const y = h[1], a = h[0] <= start ? Math.asin(gap(y) / wide(y)) : h[0];
        points.push(reach(upper, new Vector3(middle(y), y, (front(y) + back(y)) / 2), new Vector3(side * Math.sin(a), 0, Math.cos(a)), 0.0002));
    };
    for (const h of half) { put(h, 1); }
    for (const h of half.slice().reverse()) { put(h, -1); }
    return cord("piping", points, 0.0040, true);
}

export async function buildBoots(rig: Rig, to: Sculpt): Promise<void> {
    const parts: { m: Stamp; color: Color; open: number; sheet: boolean }[] = [];
    const add = (m: Stamp, color: Color, open = 0.5, sheet = false): void => { parts.push({ m, color, open, sheet }); };
    for (const side of [1, -1]) { add(await shaftHalf(side), LEATHER, 0.5, true); }
    add(await lower(), LEATHER, 0.5, true);
    await task.wait();
    add(await lining(), DARK, 0.1);
    add(tongue(), TONGUE);
    await task.wait();
    s.detail(8, () => { add(piping(), TRIM); });
    await task.wait();
    s.detail(8, () => { for (const m of laces()) { add(m, LACE); } });
    await task.wait();
    s.detail(10, () => { for (const m of eyelets()) { add(m, EYE); } });
    await task.wait();
    const { sole, heel } = await soles();
    add(sole, SOLE); add(heel, SOLE);
    // The blue tab the laces hold, and the bar on the toe, each on a dark plate that draws its edge.
    const tab = s.atProfile(s.rect(0.0165, 0.0285, 0.0015), { y: 0.1330 }), bar = s.atProfile(s.poly([new Vector2(-0.0190, 0.1235), new Vector2(-0.0165, 0.1150), new Vector2(0, 0.1168), new Vector2(0.0165, 0.1150), new Vector2(0.0190, 0.1235), new Vector2(0, 0.1262)], 0.0012), {});
    add(laidOn(sliced(slab("tabline", s.offset(tab, 0.0011), -0.001, 0.0012), 1, 0.006), onFront), DARK);
    add(laidOn(sliced(slab("tab", tab, 0, 0.0026, 0.0006), 1, 0.006), onFront), TAB);
    await task.wait();
    add(laidOn(sliced(slab("barline", s.offset(bar, 0.0011), -0.001, 0.0005), 0, 0.005), onTop), DARK);
    add(laidOn(sliced(slab("bar", bar, 0, 0.0014, 0.0004), 0, 0.005), onTop), TRIM);
    await task.wait();
    for (const side of [1, -1]) {
        const tag = side === 1 ? "_l" : "_r", calf = rig.id.get("calf" + tag)!, sole1 = rig.id.get("foot" + tag)!, ball = rig.id.get("ball" + tag)!;
        const hang: Hang = (_x, y, z, _u, _v, load) => {
            // Stiff leather: the bend at the ankle runs from a hand's breadth up the shaft down to the top of the heel cap, and never pinches in one place.
            const low = smoothstep(0.232 + clamp(0.20 * (z + 0.020), -0.008, 0.010), 0.066, y), toes = smoothstep(0.052, 0.108, z);
            load.add(calf, 1 - low); load.add(sole1, low * (1 - toes)); load.add(ball, low * toes);
        };
        for (const p of parts) {
            attach(to, side === 1 ? p.m : mirrored(p.m), p.color, hang, (q) => { const u = q.u, v = q.v; plain(GEAR, p.open)(q); if (p.sheet) { q.u = u; q.v = v; } });
        }
        await task.wait();
    }
}
