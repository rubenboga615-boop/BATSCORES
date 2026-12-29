// A summer sky painted in flat tones, with a few drifting clouds.
shader_type sky;
render_mode use_half_res_pass;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void sky() {
	vec3 d = EYEDIR; float y = max(d.y, 0.0); vec3 c = mix(vec3(0.74, 0.86, 0.93), vec3(0.42, 0.68, 0.90), smoothstep(0.0, 0.55, y));
	if (d.y > 0.02) {
		vec2 q = d.xz / (d.y + 0.22) * 1.3; float n = bruit(q) * 0.55 + bruit(q * 2.3) * 0.28 + bruit(q * 5.1) * 0.17;
		float t = smoothstep(0.57, 0.60, n) * smoothstep(0.03, 0.12, d.y); float s = smoothstep(0.64, 0.67, n); c = mix(c, mix(vec3(0.86, 0.91, 0.96), vec3(0.99, 0.99, 0.98), s), t * 0.9);
	}
	COLOR = pow(c, vec3(2.2));
}
