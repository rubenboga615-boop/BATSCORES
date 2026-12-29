// node build.mjs: puts the whole app into www/. Needs ../web/out/suzu.bin (made by ../web/make.sh Suzu).
import { bundle } from "../web/build.mjs"; import { execFileSync } from "child_process"; import { copyFileSync, existsSync, mkdirSync, statSync } from "fs"; import path from "path"; import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), at = (...p) => path.join(here, ...p), up = (p) => at("../suzu", p); mkdirSync(at("www"), { recursive: true });
const bin = at("../web/out/suzu.bin"), old = (f) => !existsSync(at("www", f)) || statSync(at("www", f)).mtimeMs < Math.max(statSync(bin).mtimeMs, statSync(at("../web/unwrap.mjs")).mtimeMs);
for (const [f, keep] of [["suzu.bin", "0.35"], ["suzu-light.bin", "0.12"]]) { if (old(f)) { console.log(execFileSync("node", ["unwrap.mjs", bin, at("www", f), keep], { cwd: at("../web"), encoding: "utf8" }).trim().split("\n").pop()); } }
for (const f of ["clear.png", "legs.png"]) { copyFileSync(up("assets/textures/" + f), at("www", f)); }
copyFileSync(at("../LICENSE"), at("www/LICENSE.txt")); copyFileSync(at("src/index.html"), at("www/index.html"));
await bundle(at("src/stage.ts"), at("www/stage.js"), "browser", { minify: true, legalComments: "eof", target: "es2020", alias: { MODELS: up("models"), PLAYER: up("src/player"), WORLD: up("src/world") } });
console.log("www ready");
