// The ink line: the back faces once more, swollen by about a pixel and a half at any distance.
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;
uniform sampler2D paint : source_color, filter_linear_mipmap, repeat_disable;
uniform float width = 1.7;
// Metres it stands back from the eye, so that the lining of thin cloth never shows its ink through the cloth.
uniform float recul = 0.005; uniform float retrait = 0.0;
uniform float cheveux = 0.0; uniform float uSide = 0.0; uniform vec3 uAhead = vec3(0.0, 0.0, 0.001); uniform vec3 oeil;
// Seen from the side her near cheek goes back, and the hair before it with it.
vec3 cede(vec3 at, vec2 strand, float held) {
	if (cheveux < 0.5 || uSide == 0.0) { return at; }
	float near = max(0.0, uSide * (mod(held, 2.0) * 2.0 - 1.0)), moved = floor(held * 0.5), grown = length(uAhead);
	float lock = step(2.0, mod(floor(strand.x / 10.0), 5.0)) * smoothstep(1.645, 1.570, strand.y);
	vec3 eye = normalize(oeil - at) * grown, outward = mix(cross(vec3(0.0, 1.0, 0.0), uAhead) * sign(uSide), eye, lock * smoothstep(0.0, -0.22, dot(eye, uAhead) / (grown * grown)));
	return at + near * (outward * floor(moved / 512.0) - uAhead * mod(moved, 512.0) / 8.0);
}
void vertex() {
	VERTEX = cede(VERTEX, UV2, CUSTOM0.x);
	// Works for both kinds of camera: with a flat one, distance changes nothing.
	bool flat_view = PROJECTION_MATRIX[3][3] > 0.5;
	vec3 v = (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, n = normalize(mat3(MODELVIEW_MATRIX) * NORMAL);
	float pixel = 2.0 / (PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y) * (flat_view ? 1.0 : -v.z);
	// Only sideways on the screen, so that the line is as wide wherever the surface faces.
	float out_ = clamp(pixel * width, 0.0004, 0.006);
	v.xy += n.xy / max(0.25, length(n.xy)) * out_;
	// The wider the line, the further back it lies, or it would come through in folds.
	v += (flat_view ? vec3(0.0, 0.0, -1.0) : normalize(v)) * (max(recul, out_ * 2.2) + retrait * smoothstep(0.35, 0.60, VERTEX.y));
	VERTEX = (inverse(MODELVIEW_MATRIX) * vec4(v, 1.0)).xyz;
}
void fragment() {
	// Hair is drawn in a dark brown of its own colour, so that the inside of a lock never shows as a black splinter.
	vec3 c = texture(paint, UV).rgb; if (!OUTPUT_IS_SRGB) { c = pow(c, vec3(1.0 / 2.2)); }
	c = mix(c * 0.12 + vec3(0.004, 0.0045, 0.0085), c * vec3(0.42, 0.34, 0.36), cheveux);
	ALBEDO = OUTPUT_IS_SRGB ? c : pow(c, vec3(2.2));
}
