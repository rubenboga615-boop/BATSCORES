import fs from "fs"; const v = (await import("../web/node_modules/gltf-validator/index.js")).default;
const r = (await v.validateBytes(new Uint8Array(fs.readFileSync(process.argv[2] || "hero.glb")))).issues; console.log("erreurs", r.numErrors, "avertissements", r.numWarnings, [...new Set(r.messages.map((m) => m.code))].join(" ")); process.exit(r.numErrors ? 1 : 0);
