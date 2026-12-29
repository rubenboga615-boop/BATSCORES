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
varying vec3 tone; varying float dessous; // the inner side of a lock, or a lock that lies under the others
uniform float cheveux = 0.0; uniform float uSide = 0.0; uniform vec3 uAhead = vec3(0.0, 0.0, 0.001); uniform vec3 oeil;
// Seen from the side her near cheek goes back, and the hair before it with it.
vec3 cede(vec3 at, vec2 strand, float held) {
	if (cheveux < 0.5 || uSide == 0.0) { return at; }
	float near = max(0.0, uSide * (mod(held, 2.0) * 2.0 - 1.0)), moved = floor(held * 0.5), grown = length(uAhead);
	float lock = step(2.0, mod(floor(strand.x / 10.0), 5.0)) * smoothstep(1.645, 1.570, strand.y);
	vec3 eye = normalize(oeil - at) * grown, outward = mix(cross(vec3(0.0, 1.0, 0.0), uAhead) * sign(uSide), eye, lock * smoothstep(0.0, -0.22, dot(eye, uAhead) / (grown * grown)));
	return at + near * (outward * floor(moved / 512.0) - uAhead * mod(moved, 512.0) / 8.0);
}
// Metres her thighs stand back from the eye, along the line of sight: they stay where they are on the screen, but the skirt over them always lies on top.
uniform float retrait = 0.0;
void vertex() {
	dessous = cheveux * step(4.0, floor(UV2.x / 10.0));
	VERTEX = cede(VERTEX, UV2, CUSTOM0.x);
	if (retrait > 0.0) { vec3 v = (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz; v += (PROJECTION_MATRIX[3][3] > 0.5 ? vec3(0.0, 0.0, -1.0) : normalize(v)) * retrait * smoothstep(0.35, 0.60, VERTEX.y); VERTEX = (inverse(MODELVIEW_MATRIX) * vec4(v, 1.0)).xyz; }
}
void fragment() {
	// Worked out in screen colours, which is what Compatibility paints in; the other renderers want linear light.
	vec3 c = texture(paint, UV).rgb; if (!OUTPUT_IS_SRGB) { c = pow(c, vec3(1.0 / 2.2)); }
	// The inside of her hair is a deeper brown, not the pale down it was painted with: in the shade that went grey.
	if (dessous > 0.5) { c = mix(c, vec3(0.60, 0.31, 0.18) * (0.75 + 0.35 * c.r), smoothstep(0.56, 0.66, c.g / max(c.r, 0.01)) * smoothstep(0.30, 0.45, c.r)); }
	float warm = skin * smoothstep(0.02, 0.10, c.r - c.b) * smoothstep(0.10, 0.30, c.r);
	float dark = smoothstep(0.30, 0.10, dot(c, vec3(0.2126, 0.7152, 0.0722)));
	tone = mix(mix(shade, shade * vec3(0.82, 0.84, 0.84), dark), skin_shade, max(warm, face));
	float rim = smoothstep(0.62, 0.82, 1.0 - max(0.0, dot(NORMAL, VIEW))) * (1.0 - face);
	// Kept a little under white, so that light has room; dark cloth gets a thin cool rim.
	ALBEDO = c * mix(0.93, 1.0, max(warm, face)) * (1.0 + 0.25 * rim * dark) + vec3(0.020, 0.024, 0.036) * rim * dark;
	if (!OUTPUT_IS_SRGB) { ALBEDO = pow(ALBEDO, vec3(2.2)); tone = pow(tone, vec3(2.2)); }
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
