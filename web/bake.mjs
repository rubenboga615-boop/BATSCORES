import { bundle } from "./build.mjs"; import { writeFileSync, mkdirSync } from "fs"; import { pathToFileURL } from "url"; import path from "path";
const [src, out] = process.argv.slice(2); mkdirSync("out", { recursive: true });
writeFileSync("out/entry.ts", `import bake from "${path.resolve(src)}"; import { pack } from "../pack"; const t = Date.now(); const m = await bake(); m.root.updateMatrixWorld(true); pack(m, ${JSON.stringify(path.resolve(out))}); console.log((Date.now() - t) / 1000, "s");`);
await bundle("out/entry.ts", "out/bake.mjs", "node"); await import(pathToFileURL(path.resolve("out/bake.mjs")).href);
