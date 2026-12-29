// The ink line: the back faces once more, swollen by about a pixel and a half at any distance.
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;
uniform sampler2D paint : source_color, filter_linear_mipmap, repeat_disable;
uniform float width = 1.5;
// Metres it stands back from the eye, so that the lining of thin cloth never shows its ink through the cloth.
uniform float recul = 0.012;
void vertex() {
	float far = -(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z, pixel = 2.0 / (PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y);
	VERTEX += normalize(NORMAL) * clamp(far * pixel * width, 0.0004, 0.006);
	vec3 v = (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz; v += normalize(v) * recul;
	VERTEX = (inverse(MODELVIEW_MATRIX) * vec4(v, 1.0)).xyz;
}
void fragment() { ALBEDO = texture(paint, UV).rgb * 0.12 + vec3(0.004, 0.0045, 0.0085); }
