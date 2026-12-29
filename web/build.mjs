import { build } from "esbuild"; import path from "path"; import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), e = (f) => path.join(here, "engine", f), nm = path.join(here, "node_modules");
export const clay = { name: "clay", setup(b) {
    b.onResolve({ filter: /^three-real$/ }, () => ({ path: path.join(nm, "three/build/three.module.js") }));
    b.onResolve({ filter: /^three$/ }, () => ({ path: e("three.ts") }));
    b.onResolve({ filter: /^clay$/ }, () => ({ path: e("clay.ts") }));
    b.onResolve({ filter: /^clay\/modeling$/ }, () => ({ path: e("modeling.ts") }));
} };
export const bundle = (entry, out, platform, extra = {}) => build({ entryPoints: [entry], outfile: out, bundle: true, format: "esm", platform, target: "es2022", plugins: [clay], external: platform === "node" ? ["manifold-3d"] : [], logLevel: "warning", nodePaths: [nm], ...extra });
