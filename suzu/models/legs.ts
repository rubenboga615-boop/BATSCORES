import { buildBoots } from "./boots";
import { Figure } from "./figure";
import { Rig } from "./rig";
import { Sculpt } from "./sculpt";
import { buildTrousers, trousersOf } from "./trousers";

/** Leggings and laced boots. */
export async function buildLegs(rig: Rig, fig: Figure, to: Sculpt): Promise<void> {
    await buildTrousers(rig, fig, trousersOf(rig, fig), to);
    await buildBoots(rig, to);
}
