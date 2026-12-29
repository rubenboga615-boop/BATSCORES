// Her brows once more, faintly, over the fringe, as they are drawn: without them half of an expression would be hidden. After anime-pilot, (c) 2026 Andrew DiZenzo, MIT License.
shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled, depth_draw_never;
uniform vec2 uCurve[260]; uniform float uSide; uniform vec3 uAhead; uniform vec3 uMiddle; uniform float uBehind; uniform float force = 0.6; uniform float homme = 0.0; uniform vec3 uSourcil = vec3(0.4196, 0.1725, 0.0941);
varying vec2 place;
/* Distance to a brush line that is wide.x across where it starts and wide.z where it ends. */
float brushed(vec2 p, int from, int count, vec3 wide) {
    float d = 1.0e6;
    for (int i = 0; i < count - 1; i++) {
        vec2 a = uCurve[from + i], e = uCurve[from + i + 1] - a, w = p - a;
        float h = clamp(dot(w, e) / max(dot(e, e), 1.0e-6), 0.0, 1.0), t = (float(i) + h) / float(count - 1);
        d = min(d, length(w - e * h) - 0.5 * mix(mix(wide.x, wide.y, t), mix(wide.y, wide.z, t), t));
    }
    return d;
}


void vertex() {
    place = vec2(UV2.x, UV2.y + 1480.0);
    // Drawn as if it lay a hand's breadth nearer: over her hair, but not over her hand or whoever stands before her.
    vec4 v = MODELVIEW_MATRIX * vec4(VERTEX, 1.0), near = v; bool flat_view = PROJECTION_MATRIX[3][3] > 0.5;
    near.xyz += flat_view ? vec3(0.0, 0.0, 0.05) : -normalize(v.xyz) * 0.05;
    vec4 a = PROJECTION_MATRIX * v, b = PROJECTION_MATRIX * near; POSITION = vec4(a.xy, b.z / b.w * a.w, a.w);
}
void fragment() {
    float pixel = max(0.001, 0.5 * (length(dFdx(place)) + length(dFdy(place)))), side = place.x < 0.0 ? -1.0 : 1.0; vec2 p = vec2(abs(place.x), place.y);
    if (pixel > 4.0 || p.x < 8.0 || p.x > 64.0 + 8.0 * homme || p.y < 1500.0 - 14.0 * homme || p.y > 1530.0) { discard; }
    float d = brushed(p - vec2(0.0, 3.2 * max(0.0, uSide * side)), side > 0.0 ? 98 : 208, 12, max(mix(vec3(0.9, 3.0, 0.2), vec3(3.7, 4.3, 0.4), homme), vec3(pixel * 0.9, pixel * 0.9, 0.2)));
    float seen = smoothstep(0.30, 0.05, -side * uSide) * (1.0 - uBehind) * (1.0 - smoothstep(0.55, 0.85, abs(uSide)));
    vec3 c = uSourcil; ALBEDO = OUTPUT_IS_SRGB ? c : pow(c, vec3(2.2));
    ALPHA = clamp(0.5 - d / pixel, 0.0, 1.0) * force * seen;
}
