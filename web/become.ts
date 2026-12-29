// @ts-nocheck
import { CAST, part } from "./cast"; import { creature } from "./creature"; import { swing } from "./swing"; import { locks } from "./locks"; import { add, drop, ground, puff, shape, soles } from "./shape";
/** Turns the unpacked character into the one named. */
export async function become(name, model) {
    const c = CAST[name], { root, clips } = model, before = soles(root, clips); let reach = 1;
    if (c.creature) { reach = await creature(c.creature, root, clips); } else {
        const coat = part(root, "Coat"), like = (c, r) => Math.abs(c[0] - r[0]) + Math.abs(c[1] - r[1]) + Math.abs(c[2] - r[2]) < 0.01;
        // Without her skirt the tights are cut wide and become trousers, tucked into the boots.
        if (c.skirt === false) { drop(coat, (sheet, k, p) => sheet === 1 || sheet === -1 && like(k, [0.006, 0.089, 0.085])); const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, legs = part(root, "Legs"), C = legs.geometry.getAttribute("color"); puff(legs, (x, y, z, i) => C.getX(i) < 0.06 && C.getZ(i) > 0.03 && y > 0.362 ? (0.021 * ease(0.365, 0.43, y) * (1 - 0.75 * ease(0.55, 0.95, y)) + 0.0025 * Math.sin(y * 95 + x * 40) * ease(0.37, 0.42, y) * (1 - ease(0.46, 0.60, y))) : 0); }
        if (c.sleeves === false) { drop(coat, (sheet, k, p) => sheet === 2 || Math.abs(p[0]) > (p[1] > 1.10 ? 0.13 : 0.17) && p[1] < 1.33 && sheet === -1 && !like(k, [0.56, 0.15, 0.045])); }
        if (c.crop) { locks(root, ...c.crop); for (const x of clips) { x.tracks = x.tracks.filter((t) => !/^hair/.test(t.name)); } }
        if (c.extra) { add(part(root, "Coat"), c.extra()); }
        if (c.shape) { reach = shape(root, clips, c.shape).reach; }
    }
    ground(root, clips, before, reach);
    if (c.crop) { swing(root, clips, [{ chains: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => "hair" + i), joints: 2, stiff: 30, loose: 22, damping: 0.45, air: 1.1, sag: 0.10, limit: 0.16 }]); }
    root.name = name[0].toUpperCase() + name.slice(1); return { root, animations: clips };
}
