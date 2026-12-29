import { Vector3 } from "three";
import { Gait } from "./gaits";
import { BALL, Body, DEG, Foot, HIP, HIP_AHEAD, HIP_SIDE, Hand, ankleOf, clamp, ease, mix, sole, tread, turned } from "./poser";
import { FOREARM, SHIN, THIGH, UPPER_ARM } from "./rig";

/**
 * Walking and running. A gait is one cycle of two steps, written down the way an animator would: how long a foot stands, how it rolls over the ground, how high the
 * knee comes, how the hips ride and lean, and how the arms swing. `poses(gait)` makes her body of it at any moment.
 *
 * While a foot stands it goes back at exactly the speed of the ground, so it cannot slide, and the leg is bent to reach it. In the air the thigh and the knee
 * follow curves of their own that begin and end with the angles and the speeds the standing leg has, so that no knee ever pops.
 * She wears stiff boots: they bend a little at the toes, and then she rolls over the tip. How high the heel is when she pushes off follows from the shin.
 * Nothing above the hips moves in time with anything else: the waist follows the hips, the chest the waist, then elbows, wrists, fingers and head.
 */

/** Where in the cycle a clip begins. Her left foot comes down at 0 and the right one half a cycle later: here she stands on the right and the left one swings through, which is how she sets off. */
const START = 0.66;
/** The right side is a little calmer and later than the left, or she would tick like a clock. */
const LATE = 0.010, CALM = 0.93;
const LEG = THIGH + SHIN, LONGEST = LEG * 0.995;
/** How long the speed of a standing leg goes on after it leaves the ground, in cycles. */
const PUSH = 0.028;
/** The push is worked out in so many parts, and at its end the foot still opens by so many degrees a cycle. */
const PARTS = 8, LAST = 40;
/** Metres a free foot is lifted beyond what the bend of the leg gives. */
const CLEAR = 0.014;

function begins(side: number): number { return side > 0 ? 0 : 0.5 + LATE * 0.5; }
/** When in its clip the foot on this side comes down. */
export function footfall(g: Gait, side: number): number { return (begins(side) + 1 - START) % 1 * g.cycle; }

/** 1 at `at` in the cycle, -1 half a cycle later. */
function once(p: number, at: number): number { return Math.cos((p - at) * Math.PI * 2); }
/** The same for what happens with every step. */
function twice(p: number, at: number): number { return Math.cos((p - at) * Math.PI * 4); }

/** A curve from one number to another over a time of `h` that starts and ends at these speeds. */
function bow(a: number, va: number, b: number, vb: number, h: number, t: number): number {
    const u = clamp(t / h, 0, 1), u2 = u * u, u3 = u2 * u;
    return a * (2 * u3 - 3 * u2 + 1) + va * h * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + vb * h * (u3 - u2);
}
/** A way from one place to another in a time of `h`. It takes over the speed and the change of speed at both ends, given as [place, speed, change of speed], so that nothing jolts where it begins or ends. */
function glide(a: number[], b: number[], h: number, t: number): number {
    const u = clamp(t / h, 0, 1), u2 = u * u, u3 = u2 * u, u4 = u3 * u, u5 = u4 * u;
    return a[0] * (1 - 10 * u3 + 15 * u4 - 6 * u5) + a[1] * h * (u - 6 * u3 + 8 * u4 - 3 * u5) + a[2] * h * h * (u2 - 3 * u3 + 3 * u4 - u5) / 2
        + b[0] * (10 * u3 - 15 * u4 + 6 * u5) + b[1] * h * (7 * u4 - 4 * u3 - 3 * u5) + b[2] * h * h * (u3 - 2 * u4 + u5) / 2;
}
/** The change of speed at the end of such a way if it slows down as evenly as it can. */
function evenly(a: number[], b: number[], h: number): number {
    const rest = b[0] - a[0] - a[1] * h - a[2] * h * h / 2, slows = b[1] * h - a[1] * h - a[2] * h * h;
    return a[2] + (6 * (4 * rest - slows) + 12 * (slows - 3 * rest)) / (h * h);
}
/** How much of that a landing foot does in height, ahead and with its tilt; the rest is as gentle as the ground allows. */
const EVEN = [0.4, 0.3, 0.7];
/** Place, speed and change of speed of everything `f` tells, at `q`; with `after` it looks only at what follows. */
function motion(f: (q: number) => number[], q: number, after = false): number[][] {
    const E = 0.006, a = f(after ? q : q - E), b = f(after ? q + E : q), c = f(after ? q + 2 * E : q + E);
    return a.map((v: number, i: number): number[] => [after ? v : b[i], after ? (4 * b[i] - 3 * v - c[i]) / (2 * E) : (c[i] - v) / (2 * E), (v - 2 * b[i] + c[i]) / (E * E)]);
}
/** A smooth curve through pairs of time and value that never swings past them. With `rests` it starts and ends level. */
function curve(keys: number[][], t: number, rests = false): number {
    const n = keys.length;
    let i = 0;
    while (i < n - 2 && t > keys[i + 1][0]) { i += 1; }
    const rise = (k: number): number => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]);
    const slope = (k: number): number => { if (k === 0) { return rests ? 0 : rise(0); } if (k === n - 1) { return rests ? 0 : rise(n - 2); } const a = rise(k - 1), b = rise(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
    return bow(keys[i][1], slope(i), keys[i + 1][1], slope(i + 1), keys[i + 1][0] - keys[i][0], t - keys[i][0]);
}

/** A leg from the side: the thigh ahead of straight down and the bend of the knee, in degrees, for an ankle this far below and ahead of the hip. */
function fold(down: number, ahead: number): number[] {
    const far = Math.min(LONGEST, Math.hypot(down, ahead)), c = (a: number, b: number, o: number): number => Math.acos(clamp((a * a + b * b - o * o) / (2 * a * b), -1, 1)) / DEG;
    return [Math.atan2(ahead, down) / DEG + c(THIGH, far, SHIN), 180 - c(THIGH, SHIN, far)];
}

type Step = { ankle: number[]; heel: number; toes: number };

/** How far the toes tilt when the heel is up by `heel`: they lie on the ground until the boot will not bend any further, and from then on lift with the foot. */
const SOFT = 8;
function tilted(heel: number, crease: number): number {
    const over = heel - crease;
    return heel < 0 ? heel : over < -SOFT ? 0 : over > SOFT ? over : (over + SOFT) * (over + SOFT) / (4 * SOFT);
}

/** Her body at time `t` of the clip, and for checking: what her legs do, as thigh, knee, height of the sole over the ground, how far the ankle is out of reach, the bend of the boot at the toes and how far the foot points away from the shin. */
export function poses(g: Gait): { at: (t: number) => Body; legs: (p: number, side: number) => number[] } {
    const ride = (p: number): number => -g.sit - g.bounce * twice(p, g.low);
    const hips = (p: number): number[] => [g.sway * once(p, 0.26), ride(p), 0.35 * g.bounce * twice(p, g.low + 0.16)];
    const pelvis = (p: number): number[] => [g.lean[0] + 0.45 * g.nod * twice(p, g.low + 0.02), -g.twist[0] * once(p, 0.01), g.tilt * (once(p, 0.15) + 0.16 * Math.cos((p - 0.12) * Math.PI * 6)) + 0.12 * g.tilt];
    /** Her hip joint: the right one lives half a cycle later than the left. */
    const joint = (p: number, s: number): Vector3 => { const h = hips(p); return new Vector3(s * HIP_SIDE, HIP - 0.900, HIP_AHEAD - 0.014).applyQuaternion(turned(pelvis(p))).add(new Vector3(h[0], h[1] + 0.900, h[2] + 0.014)); };

    /** A foot that came down `q` cycles ago and has its heel up by so many degrees: ankle height, ankle ahead, heel, toes. */
    const plant = (q: number, heel: number): number[] => {
        const toes = tilted(heel, g.crease), h = Math.min(0, heel) * DEG;
        // With the toes up she turns on the end of the heel, later on the ball, and last she rolls over the tip of the boot.
        const z = g.ahead - g.speed * g.cycle * q - 0.150 + BALL * Math.sin(h) + 0.150 * Math.cos(h) + (toes > 0 ? tread(toes)[1] : 0), a = ankleOf(-sole(heel, toes), z, heel);
        return [a[0], a[1], heel, toes];
    };
    /** Thigh, knee and how far the foot points away from the shin, of a standing leg. */
    const leg = (q: number, s: number, f: number[]): number[] => { const j = joint(q + begins(s), s), a = fold(j.y - f[0], f[1] - j.z); return [a[0], a[1], f[2] - a[1] + a[0]]; };

    const roll = [...g.roll], from = roll[roll.length - 1][0], still = (u: number): number => leg(u * g.stay, 1, plant(u * g.stay, curve(g.roll, u)))[2], first = still(from), gains = (first - still(from - 0.01)) / 0.01;
    // From there on the foot opens against the shin, ever more slowly, until it has its push. How high the heel is then depends on the shin, and the shin on the heel: a few rounds settle it.
    for (let i = 1; i <= PARTS; i++) {
        const u = from + (1 - from) * i / PARTS, point = bow(first, gains, g.push, LAST * g.stay, 1 - from, u - from);
        let heel = roll[roll.length - 1][1];
        for (let k = 0; k < 16; k++) { const [thigh, knee] = leg(u * g.stay, 1, plant(u * g.stay, heel)); heel = mix(heel, knee - thigh + point, 0.8); }
        roll.push([u, heel]);
    }
    const stand = (q: number): number[] => plant(q, curve(roll, q / g.stay)), bent = (q: number, s: number): number[] => leg(q, s, stand(q));

    /** The angles and speeds the free leg takes over from the standing one and gives back to it. */
    const E = 0.004, ends = [1, -1].map((s: number): number[][] => {
        const off = bent(g.stay, s), before = bent(g.stay - E, s), on = bent(0, s), after = bent(E, s);
        return [off, off.map((v: number, i: number): number => (v - before[i]) / E), on, on.map((v: number, i: number): number => (after[i] - v) / E)];
    });
    const free = (q: number, s: number): number[] => {
        const [off, leave, on, land] = ends[s > 0 ? 0 : 1], all = 1 - g.stay, t = q - g.stay, calm = s > 0 ? 1 : 0.97;
        // The speed of the standing leg dies away soon after the push, and comes back just before the foot meets the ground.
        const by = (i: number, peaks: number[][], share: number): number => {
            const on1 = land[i] * g.meet, off1 = leave[i] * PUSH, keys = [[0, off[i] + off1], ...peaks.map((k: number[]): number[] => [k[0] * all, k[1] * share]), [all, on[i] - on1]];
            return curve(keys, t, true) - off1 * Math.exp(-t / PUSH) + on1 * Math.exp((t - all) / g.meet);
        };
        return [by(0, [g.thigh], calm), by(1, [g.knee], calm), by(2, g.hang, 1)];
    };
    /** A foot in the air: ankle height, ankle ahead, heel. A little higher than the legs alone would have it, so that the toes never brush the floor. */
    const swung = (q: number, s: number): number[] => {
        const j = joint(q + begins(s), s), [thigh, knee, hang] = free(q, s), a = thigh * DEG, b = (thigh - knee) * DEG;
        return [j.y - Math.cos(a) * THIGH - Math.cos(b) * SHIN + CLEAR * ease((q - g.stay) / 0.030), j.z + Math.sin(a) * THIGH + Math.sin(b) * SHIN, knee - thigh + hang];
    };
    // The leg does not swing right down to the ground and stop there, nor is it torn off it. The foot leaves its swing early and glides to its place, taking up the
    // speed of the ground on the way, and the knee follows; and it glides off the ground into the next swing in the same manner.
    const lifts = g.stay - g.leave[0], swings = g.stay + g.leave[1], falls = 1 - g.land;
    const up = [1, -1].map((s: number): number[][][] => [motion(stand, lifts), motion((q: number): number[] => swung(q, s), swings)]);
    const down = [1, -1].map((s: number): number[][][] => [motion((q: number): number[] => swung(q, s), falls), motion(stand, 0, true)]);
    // It meets the ground while it still slows down and still sinks a little: a foot that crept over the last of the way would skim the floor.
    for (const [from, to] of down) { to[0][1] -= g.fall * g.cycle; for (const [i, a] of from.entries()) { to[i][2] = mix(to[i][2], evenly(a, to[i], g.land), EVEN[i]); } }
    const step = (p: number, s: number): Step => {
        const q = (((p - begins(s)) % 1) + 1) % 1, k = s > 0 ? 0 : 1;
        if (q <= lifts) { const f = stand(q); return { ankle: [f[0], f[1]], heel: f[2], toes: f[3] }; }
        const way = q < swings ? up[k] : down[k], from = q < swings ? lifts : falls, long = q < swings ? swings - lifts : g.land;
        const [y, z, heel] = q >= swings && q <= falls ? swung(q, s) : [0, 1, 2].map((i: number): number => glide(way[0][i], way[1][i], long, q - from));
        // Off the ground the boot is soon straight again.
        const bend = up[k][0][2][0] - up[k][0][3][0], toes = heel - bend * (1 - ease((q - lifts) / (g.leave[0] + g.leave[1] + 0.05)));
        return { ankle: [y, z], heel, toes };
    };

    const chest = (p: number): number[] => [g.lean[1] + g.nod * twice(p, g.low + 0.07), g.twist[1] * once(p, 0.045), -g.slope * once(p, 0.20) - 0.3];
    const head = (p: number): number[] => [g.lean[2] - 0.55 * g.nod * twice(p, g.low + 0.03), 0.16 * g.twist[1] * once(p, 0.10), 0.30 * g.tilt * once(p, 0.27)];
    const blend = (a: number[], b: number[], k: number): number[] => a.map((v: number, i: number): number => mix(v, b[i], k));

    /** Each arm swings against the leg on its side: shoulder first, then the elbow, the wrist and the fingers. */
    const arm = (p: number, s: number): Hand => {
        const late = s > 0 ? 0 : LATE, calm = s > 0 ? 1 : CALM, fore = (lag: number): number => 0.5 - 0.5 * s * once(p, lag + late);
        const middle = (g.swing[0] + g.swing[1]) / 2, a = (middle + (g.swing[1] - g.swing[0]) * calm * (fore(0.015) - 0.5)) * DEG, k = fore(0.075), b = a + mix(g.bend[0], g.bend[1], ease(k)) * DEG;
        const o = (g.off[0] + 2 - 5 * fore(0.02)) * DEG, c = fore(0.05), w = (g.off[1] * (1 - c) * (1 - 2 * c) + g.off[2] * 4 * c * (1 - c) + g.off[3] * c * (2 * c - 1)) * DEG, facing = turned(blend([g.lean[1] * 0.4, 0, 0], chest(p), 0.55));
        const upper = new Vector3(s * Math.sin(o), -Math.cos(o) * Math.cos(a), Math.cos(o) * Math.sin(a)).applyQuaternion(facing), lower = new Vector3(s * Math.sin(w), -Math.cos(w) * Math.cos(b), Math.cos(w) * Math.sin(b)).applyQuaternion(facing);
        // The faster the forearm goes, the further the hand trails behind it.
        const trail = g.drag * s * Math.sin((p - 0.095 - late) * Math.PI * 2), side = new Vector3(1, 0, 0).applyQuaternion(facing);
        const fingers = lower.clone().applyAxisAngle(side, (trail + g.droop) * DEG).add(new Vector3(s * 0.05, -0.05, 0));
        const palm = new Vector3(-s, -0.28, -0.12 - 0.22 * fore(0.11)).applyAxisAngle(side, 0.5 * trail * DEG);
        const p3 = upper.clone().multiplyScalar(UPPER_ARM).addScaledVector(lower, FOREARM);
        return { p: p3.toArray(), hung: true, fingers: fingers.toArray(), palm: palm.toArray(), elbow: upper.toArray(), curl: g.curl + 0.07 * once(p, s > 0 ? 0.66 : 0.18), lift: 2.4 * twice(p, g.low + 0.20) * Math.min(1, g.bounce / 0.03) - 0.35 * g.slope * s * once(p, 0.23) };
    };

    const foot = (p: number, s: number): Foot => {
        const f = step(p, s), q = (((p - begins(s)) % 1) + 1) % 1, up = q <= g.stay ? 0 : Math.pow(Math.sin((q - g.stay) / (1 - g.stay) * Math.PI), 2), out = (s > 0 ? 5 : 6.5) - 2 * up;
        // The ball stays on its line while the heel turns up over it.
        return { p: [s * (g.wide + 0.012 * up + Math.tan(out * DEG) * (ankleOf(0, 0, f.heel)[1] + 0.055)), f.ankle[0], f.ankle[1]], heel: f.heel, out, toes: f.toes };
    };
    return {
        at: (t: number): Body => {
            const p = t / g.cycle + START, low = pelvis(p), high = chest(p);
            return {
                hips: hips(p), pelvis: low, chest: high, head: head(p),
                // The waist passes the turn of the hips on to the chest a little at a time.
                waist: [blend(pelvis(p - 0.012), chest(p + 0.030), 0.33), blend(pelvis(p - 0.025), chest(p + 0.014), 0.68)],
                left: arm(p, 1), right: arm(p, -1), feet: [foot(p, 1), foot(p, -1)],
            };
        },
        legs: (p: number, s: number): number[] => {
            const f = step(p, s), j = joint(p, s), a = fold(j.y - f.ankle[0], f.ankle[1] - j.z), ball = f.ankle[0] - (ankleOf(0, 0, f.heel)[0]);
            return [a[0], a[1], ball + sole(f.heel, f.toes), Math.hypot(j.y - f.ankle[0], f.ankle[1] - j.z) - LONGEST, f.heel - f.toes, f.heel - a[1] + a[0]];
        },
    };
}
