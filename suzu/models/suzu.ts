import { AnimationClip, Matrix4, MeshStandardMaterial, Skeleton, SkinnedMesh } from "three";
import * as s from "clay/modeling";
import { skeleton } from "./bones";
import { figureOf } from "./figure";
import { buildFox, foxChains } from "./fox";
import { GAITS } from "./gaits";
import { buildHair, hairChains } from "./hair";
import { buildHead, shadeFace } from "./head";
import { buildLegs } from "./legs";
import { pilotClips } from "./moves";
import { pierced, settle } from "./motion";
import { ACROSS, DOWN, buildOutfit, looseChains, skirtChains } from "./outfit";
import { HEAD, buildRig, kneeChains } from "./rig";
import { Sculpt } from "./sculpt";
import { shadeIn } from "./shade";
import { buildTorso } from "./torso";

/** What a place invites her to, beside walking. */
const DEEDS = ["Dash", "Sit_Down", "Sit_Loop", "Sit_Up", "Climb_High", "Climb_Low", "Push_Loop", "Balance_Loop", "Punch_Left", "Punch_Right", "Kick", "Wave", "Bow", "Cheer", "Dance_Loop", "Reach"];

declare const process: { env: Record<string, string | undefined> };

/** Suzu, the fox who carries letters: her bones, the parts that hang on them, and her clips. */
export default async function bake(): Promise<s.ModelWithAnimations> {
    const { root, bones } = skeleton();
    const rig = buildRig(root, bones, [...skirtChains(), ...hairChains(), ...foxChains(), ...kneeChains()], looseChains), fig = figureOf(rig), made = (): Sculpt => new Sculpt(rig.segments);
    const torso = made(), legs = made(), outfit = made(), face = made(), hair = made();
    await buildTorso(rig, fig, torso);
    await buildLegs(rig, fig, legs);
    buildOutfit(rig, fig, outfit);
    await buildHead(rig, face);
    await buildHair(rig, hair);
    await shadeFace(face, hair);
    await shadeIn([{ sculpt: outfit, power: 0.7 }, { sculpt: legs, power: 0.8 }, { sculpt: torso, power: 0.8 }], [{ sculpt: outfit, power: 1 }, { sculpt: torso, power: 1 }, { sculpt: legs, power: 1 }, { sculpt: hair, power: 0.6 }]);
    buildFox(rig, outfit);
    const joints = new Skeleton(rig.joints, rig.inverses), parts: [string, Sculpt][] = [["Torso", torso], ["Legs", legs], ["Coat", outfit], ["Face", face], ["Hair", hair]];
    for (const [name, sculpt] of parts) {
        const mesh = new SkinnedMesh(sculpt.geometry(true), new MeshStandardMaterial());
        mesh.name = name; root.add(mesh); mesh.bind(joints, new Matrix4());
        console.log(name, sculpt.triangles);
    }
    rig.bones.get("Head")!.scale.setScalar(HEAD);
    root.name = "Suzu";
    const names = ["Idle_Loop", ...GAITS.map((g) => g.name).filter((n) => n !== "Sprint_Loop"), "Jump_Start", "Jump_Loop", "Jump_Land", "Idle_Look", ...DEEDS].filter((n) => !process.env.CLIPS || process.env.CLIPS.split(",").includes(n));
    const animations = settle(root, (await pilotClips(rig)).filter((c: AnimationClip) => names.includes(c.name)));
    // The bake checks itself: no skin may stand out through the skirt.
    for (const [name, found] of Object.entries(pierced(root, animations, DOWN, ACROSS))) { console.log("skirt", name, found.points === 0 ? "clear" : `${found.points} points, ${found.worst} mm, ${found.where}`); }
    return { root, animations };
}
