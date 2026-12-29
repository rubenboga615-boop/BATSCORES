/**
 * Small things about her run on a clock that never quite repeats: the wind in her hair, her fingers, her blinking. What has to loop sets its length in
 * seconds here, and all of them come round again in that time. 0 in the game.
 */
export const tempo = { every: 0 };

/** The clock for whatever sways or twinkles: in a loop it runs forward and back again, once, so that nothing jumps where the loop closes. */
export function swing(clock: number): number { return tempo.every > 0 ? tempo.every / (2 * Math.PI) * Math.sin(clock * 2 * Math.PI / tempo.every) : clock; }
