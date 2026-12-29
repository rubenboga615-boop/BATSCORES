// Uses the page as a person would: buttons, drag, wheel; then takes three portraits.
import { createRequire } from "module"; import http from "http"; import { readFileSync, existsSync } from "fs"; import path from "path";
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright"), mime = { ".js": "text/javascript", ".html": "text/html", ".png": "image/png" };
const server = http.createServer((q, r) => { const u = new URL(q.url, "http://x").pathname, f = path.join("site", u === "/" ? "index.html" : u); if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", mime[path.extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f)); }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-unsafe-swiftshader"] }), base = `http://localhost:${server.address().port}/`, bad = [];
const open = async (w, h, hash, scale) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale }); p.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.location().url)) { bad.push(m.text().slice(0, 200)); } }); p.on("pageerror", (e) => bad.push(String(e))); await p.goto(base + hash); await p.waitForFunction(() => window.suzu && !document.getElementById("wait"), null, { timeout: 25000 }); return p; };
if (process.argv[2] === "live") {
    const p = await open(360, 640, "", 1), view = () => p.evaluate(() => ({ ...window.suzu.view })), a = await view();
    await p.waitForTimeout(1200); const c = await view(); console.log("spins", c.turn !== a.turn);
    await p.mouse.move(180, 250); await p.mouse.down(); await p.mouse.move(260, 270, { steps: 4 }); await p.mouse.up(); const d = await view(); console.log("drag turns", d.turn !== c.turn, "stops spin", !d.spin);
    await p.click("text=Visage"); await p.waitForTimeout(2500); const e = await view(); console.log("face shot", e.far.toFixed(2), e.y.toFixed(2)); await p.mouse.move(180, 250); await p.mouse.wheel(0, 500); await p.waitForTimeout(1500); console.log("wheel", (await view()).far > e.far);
    await p.click("text=Course"); await p.waitForTimeout(800); console.log("run pressed", await p.getAttribute("#pace button:nth-child(4)", "aria-pressed"), "overflow", await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)); await p.screenshot({ path: "out/live.png" });
} else {
    const p = await open(700, 1000, "#test", 2); await p.addStyleTag({ content: "footer,header{display:none}" }); await p.waitForTimeout(300);
    for (const [name, pace, turn, y, far, secs] of [["pied", 0, 0.45, 0.92, 4.1, 0.6], ["visage", 0, 0.35, 1.51, 1.25, 0.9], ["course", 3, 1.0, 0.92, 4.3, 0.55]]) { await p.evaluate(([pace, turn, y, far, secs]) => { document.getElementById("pace").children[pace].click(); const v = window.suzu, step = v.step; Object.assign(v.view, { spin: false, turn, y, far }); for (let i = 0; i < secs * 20; i++) { step(1 / 20); } }, [pace, turn, y, far, secs]); await p.screenshot({ path: `out/suzu-${name}.png` }); }
}
console.log("errors", bad); await b.close(); server.close();
