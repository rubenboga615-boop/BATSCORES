import { Bone, Group, Quaternion } from "three";

/**
 * The bones before they are placed: name, the bone above, and which way it is turned at rest, as x, y, z, w. The right side mirrors the left.
 * Names and directions are those of the starter mannequin that comes with Clay, so clips made for it fit. Where the joints lie is said in `rig.ts`.
 */
const BONES: [string, string, number[]][] = [
    ["root", "", [-0.70711, 0, 0, 0.70711]],
    ["pelvis", "root", [0.79047, 0, 0, 0.6125]],
    ["spine_01", "pelvis", [-0.0647, 0, 0, 0.9979]],
    ["spine_02", "spine_01", [-0.07728, 0, 0, 0.99701]],
    ["spine_03", "spine_02", [-0.00027, 0, 0, 1]],
    ["neck_01", "spine_03", [0.11099, 0, 0, 0.99382]],
    ["Head", "neck_01", [-0.07867, 0, 0, 0.9969]],
    ["clavicle_l", "spine_03", [-0.60402, -0.3451, -0.35672, 0.62355]],
    ["upperarm_l", "clavicle_l", [0.18027, 0.68385, -0.17984, 0.68375]],
    ["lowerarm_l", "upperarm_l", [0.01718, -2e-05, 0, 0.99985]],
    ["hand_l", "lowerarm_l", [-0.00862, 0, 0, 0.99996]],
    ["index_01_l", "hand_l", [0, 0.70711, 0, 0.7071]],
    ["index_02_l", "index_01_l", [0, 0, 0, 1]],
    ["index_03_l", "index_02_l", [0, 0, 0, 1]],
    ["index_04_leaf_l", "index_03_l", [0, 1, 0, 0]],
    ["middle_01_l", "hand_l", [-0.0167, 0.70691, -0.0167, 0.70691]],
    ["middle_02_l", "middle_01_l", [0, 0, 0.00151, 1]],
    ["middle_03_l", "middle_02_l", [0, 0, -0.00113, 1]],
    ["middle_04_leaf_l", "middle_03_l", [0, 1, 0, 0]],
    ["pinky_01_l", "hand_l", [-0.02371, 0.70671, -0.02371, 0.70671]],
    ["pinky_02_l", "pinky_01_l", [0, 0, -0.00083, 1]],
    ["pinky_03_l", "pinky_02_l", [0, 0, 0.00061, 1]],
    ["pinky_04_leaf_l", "pinky_03_l", [0, 1, 0, 0]],
    ["ring_01_l", "hand_l", [-0.01259, 0.707, -0.01259, 0.70699]],
    ["ring_02_l", "ring_01_l", [0, 0, 1e-05, 1]],
    ["ring_03_l", "ring_02_l", [0, 0, -0.00107, 1]],
    ["ring_04_leaf_l", "ring_03_l", [0, 1, 0, 0]],
    ["thumb_01_l", "hand_l", [0.24741, 0.94579, 0.20344, 0.05358]],
    ["thumb_02_l", "thumb_01_l", [-0.00014, -7e-05, 5e-05, 1]],
    ["thumb_03_l", "thumb_02_l", [0.00025, 8e-05, -0.00054, 1]],
    ["thumb_04_leaf_l", "thumb_03_l", [0, 0.50618, 0, 0.86243]],
    ["thigh_l", "pelvis", [0.99248, 0, 0, 0.12237]],
    ["calf_l", "thigh_l", [0.03659, -0.00013, 0, 0.99933]],
    ["foot_l", "calf_l", [-0.52907, -0.00033, 0.00034, 0.84858]],
    ["ball_l", "foot_l", [0.00014, -0.96431, 0.26479, 0.0005]],
    ["ball_leaf_l", "ball_l", [0, 0, 0, 1]],
];

/** A bare skeleton: the group that holds it, and its bones in the order the skin counts them. */
export function skeleton(): { root: Group; bones: Bone[] } {
    const root = new Group(), bones: Bone[] = [], made = new Map<string, Bone>();
    const add = (name: string, above: string, turn: Quaternion): void => {
        const b = new Bone();
        b.name = name;
        b.quaternion.copy(turn.normalize());
        (made.get(above) ?? root).add(b);
        made.set(name, b);
        bones.push(b);
    };
    for (const [name, above, [x, y, z, w]] of BONES) {
        add(name, above, new Quaternion(x, y, z, w));
        if (name.endsWith("_l")) { add(name.slice(0, -2) + "_r", above.endsWith("_l") ? above.slice(0, -2) + "_r" : above, new Quaternion(x, -y, -z, w)); }
    }
    root.updateMatrixWorld(true);
    return { root, bones };
}
