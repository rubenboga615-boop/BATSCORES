// Scenery in her style: the paint a little flattened, one crisp lavender shade, and the far things going into the sky.
shader_type spatial;
render_mode ambient_light_disabled, specular_disabled;
uniform sampler2D paint : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 teinte : source_color = vec3(1.0);
// Metres one picture covers; 0: the mesh has its own uv. `fixe`: painted in the world, not on the thing.
uniform float echelle = 0.0; uniform float fixe = 1.0; uniform float herbe = 0.0; uniform float plat = 0.72;
uniform vec3 ombre = vec3(0.60, 0.61, 0.78); uniform vec3 loin = vec3(0.74, 0.86, 0.93);
varying vec3 p; varying vec3 n; varying vec3 ton; varying vec3 monde;
void vertex() { monde = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; p = mix(VERTEX, monde, fixe); n = mix(NORMAL, normalize(mat3(MODEL_MATRIX) * NORMAL), fixe); }
void fragment() {
	vec2 uv = UV;
	if (echelle > 0.0) { vec3 a = abs(n); uv = (a.y > 0.6 ? p.xz : (a.x > a.z ? vec2(p.z, -p.y) : vec2(p.x, -p.y))) / echelle; }
	vec3 c = mix(texture(paint, uv).rgb, textureLod(paint, uv, 4.0).rgb, plat) * teinte; c = mix(c, vec3(dot(c, vec3(0.333))), -0.05) * 1.08;
	if (!OUTPUT_IS_SRGB) { c = pow(c, vec3(1.0 / 2.2)); }
	if (herbe > 0.5) {
		// Broad patches of lighter and darker green, with an edge.
		vec2 q = monde.xz; float w = sin(q.x * 0.31 + sin(q.y * 0.23) * 2.0) + sin(q.y * 0.37 + sin(q.x * 0.19) * 2.0);
		c = mix(vec3(0.47, 0.66, 0.36), vec3(0.56, 0.74, 0.40), smoothstep(0.10, 0.16, w)) * (0.82 + 0.5 * dot(c, vec3(0.333)));
	}
	float d = length(VERTEX); c = mix(c, loin, 0.92 * smoothstep(30.0, 95.0, d));
	ton = mix(ombre, vec3(1.0), smoothstep(30.0, 95.0, d));
	ALBEDO = c; if (!OUTPUT_IS_SRGB) { ALBEDO = pow(c, vec3(2.2)); ton = pow(ton, vec3(2.2)); }
}
void light() { if (LIGHT_IS_DIRECTIONAL) { float l = smoothstep(0.03, 0.09, dot(NORMAL, LIGHT)) * smoothstep(0.25, 0.75, ATTENUATION); DIFFUSE_LIGHT += mix(ton, vec3(1.0), l) * LIGHT_COLOR / PI; } }
