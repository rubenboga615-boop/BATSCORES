import { Color, Mesh, Object3D, SRGBColorSpace, ShaderMaterial, Texture } from "three";
import { assets } from "clay";
import { Face } from "./face";
import { PAINT as COAT } from "./paint/coat";
import { BEND, PAINT as HAIR } from "./paint/hair";
import { PAINT as LEGS } from "./paint/legs";
import { PAINT as TORSO } from "./paint/torso";
import { Paint, dress, toon, toonFace } from "./toon";

function sheet(t: Texture): Texture { t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }

/** Paints a freshly loaded model of her, which must still stand as it was built. Returns her face, to be updated once a frame, her meshes, `shine`, which gives all of her a light of her own, and `gear`, the paint of her belt and pistol. */
export function paintPilot(model: Object3D): { face: Face; meshes: Mesh[]; shine: (light: Color) => void; gear: ShaderMaterial<Paint> } {
    const head = model.getObjectByName("Head"), found: Mesh[] = [];
    if (head === undefined || head === null) { throw new Error("she has no head"); }
    const face = new Face(head, model), skin = toonFace(face);
    // Each part's sheet of prints. A part that has none uses clear.png.
    const torso = toon(TORSO, sheet(assets.texture("assets/textures/clear.png"))), legs = toon(LEGS, sheet(assets.texture("assets/textures/legs.png")));
    const coat = toon(COAT, sheet(assets.texture("assets/textures/clear.png"))), hair = toon(HAIR, sheet(assets.texture("assets/textures/clear.png")), BEND);
    model.traverse((o: Object3D): void => { if (o instanceof Mesh) { found.push(o); } });
    for (const m of found) {
        m.frustumCulled = false;
        if (m.name === "Face") { dress(m, skin); } else { dress(m, m.name === "Torso" ? torso : m.name === "Legs" ? legs : m.name === "Coat" ? coat : hair); }
    }
    const shine = (light: Color): void => { skin.uniforms.uAura.value.copy(light); for (const m of [torso, legs, coat, hair]) { m.uniforms.uAura.value.copy(light); } };
    return { face, meshes: found, shine, gear: legs };
}
