// @ts-nocheck
/** People and monsters made from one finished character. `node cast.mjs [name...]` builds them, `out/<name>.bin` holds each. */
import { SkinnedMesh } from "three";
import { horn, mirror } from "./shape";

const lin = (h) => [16, 8, 0].map((s) => { const v = (h >> s & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const part = (root, name) => { let f; root.traverse((o) => { if (o instanceof SkinnedMesh && o.name === name) { f = o; } }); return f; };
const both = (stamp, rest) => [{ stamp, ...rest }, { stamp: mirror(stamp), ...rest }];

/** name: what is changed in build, what is added or left out, and the colours (slots of app/src/look.ts). */
export const CAST = {
    suzu: { title: "Suzu", look: {} },
    miko: { title: "Miko, l'apprentie", shape: { size: 0.80, head: 1.42, neck: [0.7, 0.9], shoulders: 0.85, chest: [0.92, 0.88, 0.95], waist: [1.05, 0.85, 1.05], bust: 0.25, upperarm: [0.80, 1.05], forearm: [0.80, 1.05], hands: 1.05, thigh: [0.72, 1.05], shin: [0.72, 1.08], feet: 1.10, skirt: 1.05, tail: 1.15 },
        look: { colors: { hair: "#e8c070", inner: "#f5e0a8", fur: "#e8c070", eyes: "#3fa566", dress: "#c14d7c", sash: "#6fb7e0", boots: "#e8e2d8" } } },
    goro: { title: "Goro, le guerrier", shape: { size: 1.10, head: 0.92, neck: [1.0, 1.55], shoulders: 1.06, chest: [1.42, 1.06, 1.35], waist: [1.42, 1.0, 1.30], hips: [1.14, 1, 1.15], bust: 0, upperarm: [1.08, 1.85], forearm: [1.06, 1.60], hands: 1.28, thigh: [1.04, 1.30], shin: [1.06, 1.30], feet: 1.22, skirt: 1.05, pose: { upperarm_l: [0, 0, 2], upperarm_r: [0, 0, -2] } }, skirt: false, crop: [lin(0x2b2f3f), { flare: 0.026, spike: 0.050, sweep: 30, wide: 0.022 }],
        look: { ears: false, tail: false, mark: false, colors: { hair: "#2b2f3f", eyes: "#3f8fd8", skin: "#d9a077", dress: "#2f3f86", sash: "#a32638", under: "#3a4a78", blouse: "#2d2a36", trim: "#d9dde4", boots: "#23202a" } } },
    boro: { title: "Boro, le cuisinier", shape: { size: 0.98, head: 1.02, neck: [0.75, 1.7], shoulders: 0.92, chest: [1.50, 0.96, 1.55], waist: [1.85, 0.95, 1.75], hips: [1.55, 1, 1.50], bust: 0, belly: 0.060, upperarm: [0.92, 2.0], forearm: [0.90, 1.65], hands: 1.15, thigh: [0.78, 1.55], shin: [0.80, 1.40], feet: 1.15, skirt: 1.10, pose: { upperarm_l: [0, 0, 9], upperarm_r: [0, 0, -9] } }, skirt: false, sleeves: false, crop: [lin(0xa04a22), { long: 0.92, flare: 0.014, spike: 0.020, sweep: -20, wide: 0.021, curl: 9, seed: 11 }],
        look: { ears: false, tail: false, mark: false, colors: { hair: "#a04a22", eyes: "#6b4630", skin: "#efc3a0", dress: "#d98a2b", sash: "#d98a2b", blouse: "#ffffff", under: "#39507a" } } },
    yuna: { title: "Yuna, la gardienne", shape: { size: 1.06, head: 0.90, neck: [1.45, 0.88], shoulders: 1.02, chest: [0.92, 1.05, 0.92], waist: [0.90, 1.10, 0.92], hips: [0.92, 1, 0.92], bust: 0.6, upperarm: [1.15, 0.88], forearm: [1.18, 0.88], hands: 1.0, thigh: [1.20, 0.86], shin: [1.24, 0.86], feet: 0.98, skirt: 1.05 },
        look: { ears: false, tail: false, colors: { hair: "#d9dbe6", inner: "#aeb6d6", eyes: "#8a55c8", skin: "#8d5636", dress: "#6b3f8f", sash: "#e0a63a", blouse: "#c9d8e8", boots: "#39507a" } } },
    oni: { title: "Oni, l'ogre", shape: { size: 1.38, head: 0.92, neck: [0.55, 2.3], shoulders: 1.02, chest: [1.85, 1.05, 1.80], waist: [1.70, 0.92, 1.60], hips: [1.35, 1, 1.35], bust: 0, belly: 0.030, upperarm: [1.25, 2.7], forearm: [1.35, 2.5], hands: 1.85, thigh: [0.76, 1.75], shin: [0.72, 1.70], feet: 1.45, skirt: 1.12, pose: { spine_02: [12, 0, 0], spine_03: [16, 0, 0], neck_01: [-12, 0, 0], Head: [-12, 0, 0], upperarm_l: [-18, 0, 4], upperarm_r: [-18, 0, -4] } }, skirt: false, sleeves: false, crop: [lin(0x23202a), { long: 1.08, flare: 0.045, spike: 0.080, wide: 0.025, back: true, seed: 8 }],
        extra: () => [
            ...both(horn([[0.040, 1.585, 0.052], [0.062, 1.632, 0.066], [0.074, 1.690, 0.050], [0.062, 1.742, 0.018]], 0.019, 12), { color: (x, y) => lin(y > 1.68 ? 0x8a7a5c : 0xf0e2c0), kind: 1, bone: "Head" }),
            ...both(horn([[0.018, 1.430, 0.072], [0.021, 1.437, 0.088], [0.024, 1.456, 0.094], [0.025, 1.476, 0.090]], 0.0068, 8), { color: lin(0xfff6e0), kind: 1, bone: "Head" }),
        ], look: { ears: false, tail: false, mark: false, colors: { hair: "#23202a", eyes: "#e0a63a", skin: "#c8504a", dress: "#4a3a2a", sash: "#e0a63a", blouse: "#4a3a2a", trim: "#a45a2a", under: "#5b2a34", boots: "#3a2f2a" } } },
    golem: { title: "Golem de pierre", creature: "golem" },
    kabu: { title: "Kabu, l'esprit des bois", creature: "kabu" },
};
