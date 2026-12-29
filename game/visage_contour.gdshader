// The ink line round her face. From the front nose and lips have none; it comes as she turns to profile. After anime-pilot, (c) 2026 Andrew DiZenzo, MIT License.
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;
uniform float width = 1.5; uniform float uTurned = 0.0; uniform float uSide = 0.0;
varying float shown; varying vec3 paint_;

uniform vec3 uAhead;
uniform vec3 uMiddle;
// Seen from the side the near cheek is pressed back to where a drawn profile has it, or it would hide the eye. In millimetres.
float cheek(vec3 at, vec2 spot) {
    if (uSide == 0.0 || spot.y < 1424.0 || spot.y > 1590.0 || abs(spot.x) > 90.0) { return 0.0; }
    float x = spot.x * sign(uSide), part = abs(uSide) * (x < 0.0 ? smoothstep(0.86, 1.0, abs(uSide)) : 1.0);
    x = abs(x);
    float o = x - 19.4, m = x - 14.0, eye = 70.8 - (o < 0.0 ? 1.6 * o : 0.356 * o + 0.0089 * o * o), mouth = 68.7 - (m < 0.0 ? 0.98 * m : 0.45 * m + 0.0080 * m * m) + 2.0 * max(0.0, 6.0 - x);
    float most = mix(mouth, eye, smoothstep(1438.0, 1462.0, spot.y)) + 1.1 * max(0.0, spot.y - 1516.0), ahead = dot(at - uMiddle, uAhead) / dot(uAhead, uAhead) - 6.0;
    return part * max(0.0, ahead - most) * smoothstep(1424.0, 1431.0, spot.y);
}

void vertex() {
    vec2 at = vec2(UV2.x, UV2.y + 1480.0); paint_ = CUSTOM0.rgb;
    float nose = smoothstep(1420.0, 1425.0, at.y) * smoothstep(1487.0, 1480.0, at.y) * smoothstep(20.0, 15.0, abs(at.x)), tip = smoothstep(17.0, 7.0, abs(at.y - 1460.0));
    shown = mix(1.0, smoothstep(mix(0.80, 0.22, tip), mix(1.0, 0.42, tip), uTurned), nose);
    float x = at.x * sign(uSide), above = smoothstep(1410.0, 1413.0, at.y - 0.6 * x), aside = abs(uSide);
    float hollow = smoothstep(6.0, 8.0, x) * smoothstep(1478.0, 1475.0, at.y) * smoothstep(0.88, 0.97, aside), middle = smoothstep(13.0, 16.0, x) * smoothstep(1524.0, 1518.0, at.y) * smoothstep(0.02, 0.15, aside);
    shown *= 1.0 - smoothstep(66.0, 60.0, x) * above * max(hollow, middle);
    VERTEX -= uAhead * cheek(VERTEX, at);
    bool flat_view = PROJECTION_MATRIX[3][3] > 0.5;
    vec3 v = (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, n = normalize(mat3(MODELVIEW_MATRIX) * NORMAL);
    float pixel = 2.0 / (PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y) * (flat_view ? 1.0 : -v.z);
    v += n * clamp(pixel * width, 0.0004, 0.006) * shown;
    // A little behind the skin, or from afar it would come through as specks on her cheek.
    v += (flat_view ? vec3(0.0, 0.0, -1.0) : normalize(v)) * 0.003;
    VERTEX = (inverse(MODELVIEW_MATRIX) * vec4(v, 1.0)).xyz;
}
void fragment() { if (shown < 0.30) { discard; } vec3 c = paint_ * vec3(0.16, 0.07, 0.06) + vec3(0.030, 0.012, 0.012); ALBEDO = OUTPUT_IS_SRGB ? pow(c, vec3(1.0 / 2.2)) : c; }
