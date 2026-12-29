// node cast.mjs [name...]: builds the cast (cast.ts) out of out/suzu.bin into out/<name>.bin.
import { bundle } from "./build.mjs"; import { rmSync, writeFileSync } from "fs"; import { pathToFileURL } from "url"; import path from "path";
const e = `out/cast_${process.pid}`;
writeFileSync(e + ".ts", `import { readFileSync } from "fs"; import { CAST } from "../cast"; import { become } from "../become"; import { pack } from "../pack"; import { unpack } from "../unpack";
const want = ${JSON.stringify(process.argv.slice(2))}; for (const n of want.length ? want : Object.keys(CAST)) { if (n === "suzu") { continue; } const b = readFileSync("out/suzu.bin"), m = await become(n, unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); m.root.updateMatrixWorld(true); pack(m, "out/" + n + ".bin"); }`);
await bundle(e + ".ts", e + ".mjs", "node", { logLevel: "error" }); try { await import(pathToFileURL(path.resolve(e + ".mjs")).href); } finally { rmSync(e + ".ts"); rmSync(e + ".mjs"); }
