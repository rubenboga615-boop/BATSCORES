/** Stand-in for the small part of "clay" the models use. */
export const task = { wait: async (): Promise<void> => {} };
export function setAnimationMarkers(_clip: unknown, _marks: unknown): void {}
export const assets: { texture: (path: string) => any; gltf: (path: string) => any } = {
    texture: () => { throw new Error("no textures here"); }, gltf: () => { throw new Error("no gltf here"); },
};
