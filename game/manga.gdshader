// The drawn look: one crisp tone of shade, tinted, and a thin rim. Goes on every surface of a character; personnage.gd puts it there.
shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, cull_back;
uniform sampler2D paint : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
// What shade does to a colour: skin warms, cloth turns to lavender.
uniform vec3 shade = vec3(0.56, 0.54, 0.72);
uniform vec3 skin_shade = vec3(0.93, 0.76, 0.73);
uniform float skin = 0.0;
// 1 on the face: its light comes from the side only, so that no shadow cuts across nose and cheeks.
uniform float face = 0.0;
varying vec3 tone;
void fragment() {
	vec3 c = texture(paint, UV).rgb;
	float warm = skin * smoothstep(0.02, 0.10, c.r - c.b) * smoothstep(0.10, 0.30, c.r);
	float dark = smoothstep(0.30, 0.10, dot(c, vec3(0.2126, 0.7152, 0.0722)));
	tone = mix(mix(shade, shade * vec3(0.82, 0.84, 0.84), dark), skin_shade, max(warm, face));
	float rim = smoothstep(0.62, 0.82, 1.0 - max(0.0, dot(NORMAL, VIEW))) * (1.0 - face);
	// Kept a little under white, so that light has room; dark cloth gets a thin cool rim.
	ALBEDO = c * 0.93 * (1.0 + 0.25 * rim * dark) + vec3(0.020, 0.024, 0.036) * rim * dark;
}
void light() {
	vec3 n = NORMAL;
	if (face > 0.5) { vec3 up = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz); n = normalize(n - up * dot(n, up) * 0.85); }
	vec3 l = LIGHT;
	float turned = dot(n, l) * 0.5 + 0.5 + face * 0.10;
	float lit = smoothstep(0.490, 0.525, turned);
	if (LIGHT_IS_DIRECTIONAL) { lit *= mix(1.0, smoothstep(0.15, 0.85, ATTENUATION), 0.9 * (1.0 - face)); DIFFUSE_LIGHT += mix(tone, vec3(1.0), lit) * LIGHT_COLOR / PI; }
	else { DIFFUSE_LIGHT += lit * ATTENUATION * LIGHT_COLOR / PI; }
}
