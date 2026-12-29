// @ts-nocheck
/** Browser side of `assets`: loads the prints, and lets others wait until they are there. */
import { TextureLoader } from "three"; import { assets } from "clay";
export const loads = [];
assets.texture = (p) => { let ok, bad; loads.push(new Promise((r, x) => { ok = r; bad = x; })); return new TextureLoader().load(p.replace("assets/textures/", ""), ok, undefined, () => bad(Error("missing " + p))); };
