/** three.js, with a ShaderMaterial that skins, lights and colours by itself, as Clay's does. */
// @ts-nocheck
import { ShaderMaterial as Base, UniformsLib, UniformsUtils } from "three-real";
export * from "three-real";
export class ShaderMaterial extends Base {
    constructor(p) {
        if (p === undefined) { super(); return; }
        const q = { ...p, vertexColors: true };
        if (p.lights) { q.uniforms = Object.assign(UniformsUtils.clone(UniformsLib.lights), p.uniforms); }
        let v = p.vertexShader;
        v = v.replace("void main() {", "#include <skinning_pars_vertex>\nvoid main() {\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n");
        if (!v.includes("#include <common>")) { v = "#include <common>\n" + v; }
        q.vertexShader = v.replaceAll("vec4(position, 1.0)", "vec4(transformed, 1.0)").replaceAll("vec4(normal, 0.0)", "vec4(objectNormal, 0.0)");
        q.vertexShader = q.vertexShader.replace("#include <shadowmap_vertex>", "vec4 worldPosition = at;\n    #include <shadowmap_vertex>").replace(/(    for \(int i = 0; i < NUM_POINT_LIGHTS[\s\S]*?\n    \})/, "#if NUM_POINT_LIGHTS > 0\n$1\n#endif");
        q.fragmentShader = p.fragmentShader.replace(/\bpatch\(/g, "patched(").replace(/(    for \(int i = 0; i < NUM_POINT_LIGHTS[\s\S]*?\n    \})/, "#if NUM_POINT_LIGHTS > 0\n$1\n#endif");
        super(q);
    }
}
