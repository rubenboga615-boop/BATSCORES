import { AnimationClip } from "three";
import recorded from "../motion/real.json";
import { ALL, Figure, Real } from "./poser";

type Clip = { seconds: number; speed: number; loop: boolean; file: string; frames: Record<string, number[][]> };
export const REAL = recorded as unknown as Record<string, Clip>;
/** How far her fingers close. */
const CURL: Record<string, number> = { Kick: 0.85, Punch_Left: 1, Punch_Right: 1, Cheer: 0.8, Wave: 0.06, Trot_Loop: 0.42, Jog_Loop: 0.5, Run_Loop: 0.55 };

/** The clips that were not thought up but filmed: a person's movement (CMU motion capture, see motion/prendre.py) on her bones. */
export async function realClips(her: Figure): Promise<AnimationClip[]> {
    const out: AnimationClip[] = [];
    for (const [name, c] of Object.entries(REAL)) {
        const last = c.frames.hip.length - 1;
        const at = (t: number): Real => {
            const x = Math.min(last, t / c.seconds * last), i = Math.min(last - 1, Math.floor(x)), u = x - i, real: Record<string, number[]> = {};
            for (const [k, rows] of Object.entries(c.frames)) { real[k] = rows[i].map((v: number, a: number): number => v + (rows[i + 1][a] - v) * u); }
            return { real, curl: CURL[name] ?? 0.24 };
        };
        out.push(await her.clip(name, c.seconds, name.endsWith("_Loop") && c.seconds > 5 ? 30 : 60, c.loop, ALL, at, !c.loop));
    }
    return out;
}
