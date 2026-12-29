// The ink line: the back faces once more, swollen by about a pixel and a half at any distance.
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;
uniform sampler2D paint : source_color, filter_linear_mipmap, repeat_disable;
uniform float width = 1.7;
// Metres it stands back from the eye, so that the lining of thin cloth never shows its ink through the cloth.
uniform float recul = 0.005;
void vertex() {
	// Works for both kinds of camera: with a flat one, distance changes nothing.
	bool flat_view = PROJECTION_MATRIX[3][3] > 0.5;
	vec3 v = (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, n = normalize(mat3(MODELVIEW_MATRIX) * NORMAL);
	float pixel = 2.0 / (PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y) * (flat_view ? 1.0 : -v.z);
	// Only sideways on the screen, so that the line is as wide wherever the surface faces.
	v.xy += n.xy / max(0.25, length(n.xy)) * clamp(pixel * width, 0.0004, 0.008);
	v += (flat_view ? vec3(0.0, 0.0, -1.0) : normalize(v)) * recul;
	VERTEX = (inverse(MODELVIEW_MATRIX) * vec4(v, 1.0)).xyz;
}
void fragment() { ALBEDO = texture(paint, UV).rgb * 0.12 + vec3(0.004, 0.0045, 0.0085); }
