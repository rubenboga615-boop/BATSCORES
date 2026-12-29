/**
 * Her paces, from slowest to fastest: the three of the keys (walk, jog, sprint) and three more, so that the way from one
 * to the next is short. gait.ts makes them move; the game picks and times them by `speed` and `cycle`.
 */
export type Gait = {
    name: string;
    /** Metres a second, and seconds for two steps. */
    speed: number; cycle: number;
    /** The share of the cycle that one foot stands, and how far ahead of her middle its ball comes down, in metres. */
    stay: number; ahead: number;
    /** How far the hips sink below standing height on the whole, how far they go up and down about that, in metres, and when after a footfall they are lowest, in cycles. */
    sit: number; bounce: number; low: number;
    /** Heel up from the ground in degrees through the time the foot stands: pairs of time (0 to 1) and angle. Below zero she lands on her heel. After the last pair she pushes off. */
    roll: number[][];
    /** The push: how far the foot points away from the shin when it leaves the ground, and how far the boot bends at the toes at most. Degrees. */
    push: number; crease: number;
    /** In the air: when (0 to 1) the thigh is highest and how high, when the knee is bent most and how much. */
    thigh: number[]; knee: number[];
    /** When and how far the foot points away from the shin: it hangs until the knee is bent most, and then the toes are drawn up, below zero, to land. */
    hang: number[][];
    /** How long before it lands a foot takes up the speed of the ground, in cycles. The flatter it comes down, the longer, or it slides over the last of the way. */
    meet: number;
    /** How long before and after the end of its stand a foot glides off the ground, and how long before it lands it begins to glide down, in cycles. How fast it still sinks when it meets the ground, in m/s. */
    leave: number[]; land: number; fall: number;
    /** Ankles from the middle line in metres. */
    wide: number;
    /** Lean of hips, chest and head, and how much the chest nods with each step. Degrees, as all below. */
    lean: number[]; nod: number;
    /** Turn of the hips and, against it, of the chest. Sway of the hips over the standing foot in metres, and how far they drop on the free side. */
    twist: number[]; sway: number; tilt: number;
    /** How far the shoulders slope the other way than the hips. */
    slope: number;
    /** Upper arms back and forward; elbows bent behind and in front; how far the upper arm, and the forearm behind, beside and in front of her, are off her side. */
    swing: number[]; bend: number[]; off: number[];
    /** How far the hands drag behind, how far they hang from the wrist, and how curled the fingers are. */
    drag: number; droop: number; curl: number;
};

export const GAITS: Gait[] = [
    {
        name: "Stroll_Loop",
        speed: 0.75, cycle: 1.24, stay: 0.57, ahead: 0.310, sit: 0.016, bounce: 0.011, low: 0.035, roll: [[0, -11], [0.12, -3.5], [0.23, 0], [0.38, 1.2], [0.50, 4], [0.6, 8]], push: 18, crease: 30,
        thigh: [0.70, 24], knee: [0.38, 63], hang: [[0.15, 12], [0.32, 11], [0.60, -5]], meet: 0.06, leave: [0.04, 0.12], land: 0.16, fall: 0.2, wide: 0.060, lean: [1, 0, 1], nod: 0.6, twist: [3.5, 5], sway: 0.022, tilt: 2.4, slope: 1.2,
        swing: [-13, 8], bend: [10, 20], off: [12.5, 14, 10, 1], drag: 7, droop: -4, curl: 0.24,
    },
    {
        name: "Walk_Loop",
        speed: 1.45, cycle: 0.93, stay: 0.55, ahead: 0.395, sit: 0.022, bounce: 0.016, low: 0.025, roll: [[0, -16], [0.11, -5.5], [0.22, 0], [0.36, 1.2], [0.49, 4.5], [0.6, 10]], push: 22, crease: 32,
        thigh: [0.70, 28], knee: [0.34, 62], hang: [[0.15, 16], [0.34, 16], [0.68, -5]], meet: 0.034, leave: [0.04, 0.12], land: 0.16, fall: 0.2, wide: 0.060, lean: [2, 1.5, 1], nod: 1.2, twist: [6, 8.5], sway: 0.021, tilt: 3.0, slope: 1.8,
        swing: [-25, 17], bend: [11, 34], off: [13, 15, 10, -8], drag: 13, droop: -4, curl: 0.25,
    },
    {
        name: "Trot_Loop",
        speed: 3.0, cycle: 0.74, stay: 0.29, ahead: 0.335, sit: 0.046, bounce: 0.031, low: 0.15, roll: [[0, -7], [0.14, 0], [0.4, 2], [0.56, 10]], push: 25, crease: 30,
        thigh: [0.74, 34], knee: [0.45, 86], hang: [[0.2, 22], [0.4, 22], [0.7, -5]], meet: 0.034, leave: [0.03, 0.06], land: 0.12, fall: 0.5, wide: 0.056, lean: [5, 7, 2], nod: 1.8, twist: [6, 9], sway: 0.016, tilt: 4.0, slope: 4.0,
        swing: [-38, 16], bend: [46, 84], off: [17, 17, 8, -3], drag: 12, droop: 8, curl: 0.38,
    },
    {
        name: "Jog_Loop",
        speed: 4.4, cycle: 0.68, stay: 0.23, ahead: 0.350, sit: 0.054, bounce: 0.036, low: 0.12, roll: [[0, -7], [0.15, 0], [0.36, 3], [0.52, 11]], push: 26, crease: 30,
        thigh: [0.72, 42], knee: [0.46, 90], hang: [[0.2, 24], [0.46, 24], [0.8, -5]], meet: 0.034, leave: [0.03, 0.06], land: 0.12, fall: 0.5, wide: 0.055, lean: [7, 11, 2], nod: 2.2, twist: [7, 11], sway: 0.013, tilt: 4.0, slope: 4.0,
        swing: [-52, 22], bend: [50, 106], off: [21, 20, 6, -8], drag: 13, droop: 15, curl: 0.42,
    },
    {
        name: "Run_Loop",
        speed: 5.7, cycle: 0.63, stay: 0.19, ahead: 0.350, sit: 0.060, bounce: 0.034, low: 0.10, roll: [[0, -3], [0.15, 0], [0.35, 4], [0.52, 13]], push: 27, crease: 28,
        thigh: [0.72, 54], knee: [0.45, 102], hang: [[0.2, 24], [0.46, 24], [0.8, -5]], meet: 0.034, leave: [0.03, 0.06], land: 0.12, fall: 0.5, wide: 0.052, lean: [9, 15, 3], nod: 2.2, twist: [7.5, 12], sway: 0.011, tilt: 3.8, slope: 3.6,
        swing: [-56, 27], bend: [56, 108], off: [20, 18, 4, -10], drag: 12, droop: 15, curl: 0.44,
    },
    {
        name: "Sprint_Loop",
        speed: 7.0, cycle: 0.585, stay: 0.165, ahead: 0.360, sit: 0.066, bounce: 0.031, low: 0.09, roll: [[0, -2], [0.18, 1], [0.36, 6], [0.52, 16]], push: 28, crease: 25,
        thigh: [0.72, 64], knee: [0.44, 104], hang: [[0.2, 24], [0.46, 24], [0.8, -5]], meet: 0.034, leave: [0.03, 0.06], land: 0.12, fall: 0.5, wide: 0.050, lean: [12, 20, 4], nod: 2.0, twist: [8, 13], sway: 0.009, tilt: 3.6, slope: 3.2,
        swing: [-60, 36], bend: [62, 110], off: [19, 17, 3, -11], drag: 10, droop: 12, curl: 0.46,
    },
];
