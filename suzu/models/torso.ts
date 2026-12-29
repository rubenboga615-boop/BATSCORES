import { Color, Vector3 } from "three";
import { task } from "clay";
import { CLOTH, SKIN, tone } from "../src/player/toon";
import { Figure, flesh } from "./figure";
import { Field, carve, melt, slope } from "./form";
import { buildHands, CUFF } from "./hands";
import { FLESH, Hang, attach, plain, quick } from "./kit";
import { Rig } from "./rig";
import { Sculpt, mix, smoothstep } from "./sculpt";
import { cut, hem, sheets } from "./seams";

/**
 * Her upper body: bare arms, shoulders, neck and midriff, the black top over them, the harness on that, and her gloves.
 * Top and skin are carved from the same shape a few millimetres apart and hang on the same bones, so that neither can come through the other.
 */

const TOP = new Color(0xf0e6da);
/** Where the top ends, hidden under the sash. */
function bottom(_z: number): number { return 0.978; }
/** Sheets of the drawing in `src/player/paint/torso.ts`: front and back of the top, front and back of her skin. */
const TOP_FRONT = 0, TOP_BACK = 1, SKIN_FRONT = 2, SKIN_BACK = 3;

/** Where the armholes lie: how far out to the side the top reaches at a height, and an oval, seen from the side, outside which it closes round her chest. */
const ARMHOLE = [[1.270, 0.1000], [1.290, 0.1070], [1.310, 0.1120], [1.335, 0.1145], [1.370, 0.1120], [1.395, 0.1050], [1.412, 0.0980]];
const reach = quick(ARMHOLE, 1);
/** Metres to the edge of the nearer armhole, below 0 inside it. The arm itself is always inside. */
function armhole(x: number, y: number, z: number): number {
    const down = Math.min(0, y - 1.345) / 0.071, along = (z + 0.036) / 0.055, ax = Math.abs(x);
    const edge = -melt(ax - reach(y), (1 - Math.sqrt(down * down + along * along)) * 0.055, 0.016);
    return Math.min(edge, 0.121 - ax);
}
/** The edge of the collar, higher at the back. */
function collar(z: number): number { return 1.436 + (0.030 - z) * 0.20; }

/** Metres from her skin to the outside of the top. */
const PROUD = 0.0022;
/** The outside of the top. It spans the chest instead of following every hollow, and the collar stands off her neck a little. */
export function clothOf(fig: Figure): Field {
    return (x, y, z) => {
                const yy = y;
        const dy = yy - 1.262, dz = z - 0.073, ax = Math.max(0, Math.abs(x) - 0.036);
        return melt(fig.body(x, yy, z), Math.sqrt(ax * ax + dy * dy + dz * dz) - 0.0400, 0.030) - PROUD - 0.0018 * smoothstep(1.408, 1.428, y);
    };
}

export async function buildTorso(rig: Rig, fig: Figure, to: Sculpt): Promise<void> {
    const carry = flesh(rig, fig), hang: Hang = (x, y, z, _u, _v, load) => { carry(x, y, z, (b, s) => load.add(b, s)); };
    const flat = (x: number, y: number): number[] => [x, y], cloth = clothOf(fig);

    /* ---------- her skin, as far as it shows ---------- */
    const wrist = fig.shoulder.distanceTo(fig.elbow) + fig.elbow.distanceTo(fig.wrist), out = new Vector3();
    /** How far skin that is covered lies below its true place, so that no fold of the cloth lets it through. */
    const sunk = (x: number, y: number, z: number): number => 0.003 * smoothstep(0.010, 0.020, armhole(x, y, z)) * smoothstep(0, 0.010, collar(z) - y);
    /** Skin hangs on the same bones as the cloth right over it. */
    const under: Hang = (x, y, z, _u, _v, load) => { slope(fig.body, x, y, z, out).multiplyScalar(PROUD + sunk(x, y, z)); carry(x + out.x, y + out.y, z + out.z, (b, s) => load.add(b, s)); };
    /** A box of her skin meshed at `cell` metres, without what the top and the gloves hide. */
    const patch = async (lo: number[], hi: number[], cell: number): Promise<void> => {
        const whole = await carve(fig.body, new Vector3().fromArray(lo), new Vector3().fromArray(hi), cell);
        const bare = cut(whole, (x, y, z) => {
            const arm = fig.arm(x, y, z), glove = arm.gap < 0.010 ? wrist - CUFF + 0.010 - arm.down : 1;
            // Inside the sleeves she has no skin: nothing can come through the cloth where there is nothing.
            const dressed = arm.gap < 0.012 ? Math.max(0.148 - arm.down, arm.down - 0.350) : 1;
            // It goes on under the cloth, furthest below the arm, where the two part when she reaches forward.
            const lap = mix(0.0075, 0.030, smoothstep(1.330, 1.300, y));
            return Math.min(glove, dressed, Math.max(lap - armhole(x, y, z), bottom(z) + 0.012 - y, y - collar(z) + 0.012));
        }).left;
        for (let i = 0; i < bare.position.length; i += 3) {
            const [x, y, z] = bare.position.slice(i, i + 3), by = sunk(x, y, z);
            for (let k = 0; k < 3; k++) { bare.position[i + k] -= bare.normal[i + k] * by; }
        }
        await task.wait();
        attach(to, sheets(bare, (n) => n.z > 0 ? SKIN_FRONT : SKIN_BACK, flat), FLESH, under, (p) => {
            // Her chin keeps the light off the front of her neck.
            const neck = smoothstep(1.415, 1.430, p.y) * smoothstep(0.070, 0.050, Math.abs(p.x)) * smoothstep(-0.026, -0.006, p.z);
            p.a = tone(SKIN, mix(0.5, 0.12, neck));
        });
        await task.wait();
    };
    // Shoulders and neck, her waist, and the arms the coat always hides.
    await patch([-0.30, 1.155, -0.10], [0.30, 1.478, 0.06], 0.0072);
    for (const side of [1, -1]) { await patch([side > 0 ? 0.19 : -0.42, 0.895, -0.10], [side > 0 ? 0.42 : -0.19, 1.165, 0.03], 0.0080); }

    /* ---------- the top ---------- */
    const { left, edges } = cut(await carve(cloth, new Vector3(-0.150, 0.962, -0.13), new Vector3(0.150, 1.462, 0.16), 0.0090), (x, y, z) => Math.min(armhole(x, y, z), y - bottom(z), collar(z) - y));
    await task.wait();
    attach(to, sheets(left, (n) => n.z > 0 ? TOP_FRONT : TOP_BACK, flat), TOP, hang, (p) => { p.a = tone(CLOTH); });
    for (const edge of edges) { attach(to, hem(edge, 0.0015, 0.006, 5), TOP, hang, plain(CLOTH, 0.5, (p) => { if (p.y > 1.420) { p.r = 0.045; p.g = 0.024; p.b = 0.043; } })); }
    await task.wait();

    await buildHands(rig, to);
}
