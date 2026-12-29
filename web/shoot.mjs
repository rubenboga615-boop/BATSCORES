// node shoot.mjs <who> <out.png> <columns> <view>...   view: angle,y,high[,up[,x]]
import { createRequire } from "module"; import http from "http"; import { readFileSync, existsSync, writeFileSync } from "fs"; import path from "path"; import { bundle, clay } from "./build.mjs";
const require = createRequire("/opt/node22/lib/node_modules/"), { chromium } = require("playwright");
const [who, out, cols, ...views] = process.argv.slice(2), own = who !== "pilot", S = +(process.env.S ?? 700), root = path.resolve("..");
const dirs = own ? { MODELS: path.resolve("../suzu/models"), PLAYER: path.resolve("../suzu/src/player"), WORLD: path.resolve("../suzu/src/world") } : { MODELS: root + "/models", PLAYER: root + "/src/player", WORLD: root + "/src/world" };
await bundle("studio.ts", "out/studio.js", "browser", { alias: dirs });
const mime = { ".js": "text/javascript", ".html": "text/html", ".png": "image/png" };
const server = http.createServer((q, r) => { const u = new URL(q.url, "http://x").pathname; if (u === "/") { r.setHeader("content-type", "text/html"); return r.end('<body><script type="module" src="/web/out/studio.js"></script>'); } const f = path.join(root, u); if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", mime[path.extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f)); }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: S, height: S } });
p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning" && !/GPU stall|swiftshader/i.test(m.text())) { console.log(m.text().slice(0, 1500)); } }); p.on("pageerror", (e) => console.log("ERR", e.stack));
await p.goto(`http://localhost:${server.address().port}/?size=${S}&model=/web/out/${who}.bin&assets=${own ? "suzu/assets" : "assets"}&mood=${process.env.MOOD ?? (own ? 1 : 0)}`);
await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
const shots = []; for (const v of views) { await p.evaluate((a) => window.shoot(...a), v.split(",").map(Number)); shots.push(await p.evaluate(() => document.querySelector("canvas").toDataURL())); }
await p.setViewportSize({ width: S * cols, height: S * Math.ceil(views.length / cols) }); await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${S}px)">${shots.map((s) => `<img src="${s}" style="display:block">`).join("")}`); await p.waitForTimeout(200); await p.screenshot({ path: out }); await b.close(); server.close();
