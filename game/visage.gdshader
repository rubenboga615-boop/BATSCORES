// Her face, drawn live from curves in millimetres: sharp at any distance, and everything in it can move. visage.gd moves it.
// After src/player/face.ts and toon.ts of anime-pilot, (c) 2026 Andrew DiZenzo, MIT License.
shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, cull_back;
varying vec4 paint_; varying vec2 place; varying vec3 tone;

#define LIFT 1.22
#define LESS 1.06
uniform vec2 uCurve[260];
/* Way to the viewer across her face, right and up, and how far her lids are closed. */
uniform vec2 uSlant;
uniform vec2 uShut;
uniform float uMouth = 0.0;
uniform vec2 uGaze;
uniform float uIris = 1.0;
/* 0: Suzu's face. 1: a man's: narrower eyes, no fox mark, his own colours. Where his eyes and mouth are drawn. */
uniform float homme = 0.0; uniform vec2 uOeil = vec2(36.8, 1489.2); uniform float uBouche = 1434.0; uniform vec3 uSourcil = vec3(0.4196, 0.1725, 0.0941);
uniform vec3 uTeinte[10]; // the iris, given by visage.gd
uniform float uBlush = 0.42;
uniform float uTeeth = 1.0;
/* How far she is seen from the side: 0 up to 18 degrees, then slowly up to 1 in profile, or -1 from her right. */
uniform float uSide;
/* 1 when she is seen from behind, where nothing of her face may peep past her temples. */
uniform float uBehind;
#define cover(d) clamp(0.5 - (d) / gPixel, 0.0, 1.0)

float oval(vec2 p, vec2 size) {
    vec2 q = p / size;
    float k = length(q);
    return k < 0.01 ? -min(size.x, size.y) : k * (k - 1.0) / length(q / size);
}
/* Distance to a closed outline, negative inside. */
float outlined(vec2 p, int from, int count) {
    float d = 1.0e6, s = 1.0;
    vec2 b = uCurve[from + count - 1];
    for (int i = 0; i < count; i++) {
        vec2 a = uCurve[from + i], e = b - a, w = p - a, near = w - e * clamp(dot(w, e) / max(dot(e, e), 1.0e-6), 0.0, 1.0);
        d = min(d, dot(near, near));
        bool above = p.y >= a.y, below = p.y < b.y, left = e.x * w.y > e.y * w.x;
        if ((above && below && left) || (!above && !below && !left)) { s = -s; }
        b = a;
    }
    return s * sqrt(d);
}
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

/* A four-pointed glint. */
float star(vec2 p, float size) {
    vec2 a = abs(p) / size;
    return smoothstep(1.0, 0.0, sqrt(a.x) + sqrt(a.y)) + 0.6 * smoothstep(0.34, 0.0, length(a));
}

/* A short stroke that thins out from a to b. */
float lashlet(vec2 p, vec2 a, vec2 b, float wide) {
    vec2 e = b - a, w = p - a;
    float h = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    return length(w - e * h) - 0.5 * wide * (1.0 - 0.7 * h);
}

/* The coloured part, in flat bands from deep blue under the lid to sky blue at the bottom. d is measured from its middle, right and up as the viewer
    sees it, edge is the distance to its rim, negative inside. */
vec3 irisColor(vec2 d, float edge, float far, float gPixel) {
    float soft = max(0.35, 0.7 * gPixel), xx = d.x * d.x;
    vec3 c = mix(uTeinte[0], uTeinte[1], smoothstep(1.0, 8.0, d.y));
    c = mix(c, uTeinte[2], smoothstep(-soft, soft, 0.1 - 0.018 * xx + 0.10 * d.x - d.y));
    c = mix(c, uTeinte[3], smoothstep(-soft, soft, -4.2 + 3.0 * homme - 0.010 * xx - d.y));
    // Paler flecks either side under the pupil.
    c = mix(c, vec3(1.0000, 0.9412, 0.6588), 0.85 * smoothstep(soft + 0.2, -soft - 0.2, oval(vec2(abs(d.x) - 5.3, d.y + 5.7), vec2(1.7, 1.0))));
    // Light that came in through the dome gathers across from the viewer, so the bright pool swings the other way round than the lights on top.
    float x = d.x + clamp(uSlant.x, -1.0, 1.0) * 2.4;
    c = mix(c, uTeinte[4], smoothstep(soft + 0.4, -soft - 0.4, max(abs(x) - 3.4 - 0.45 * (-7.6 + 3.4 * homme - d.y), d.y + 7.6 - 3.4 * homme)));
    // A dark rim, and a little shade inside it.
    c = mix(c, uTeinte[5], 0.55 * smoothstep(-3.2, -1.0, edge));
    c = mix(c, mix(uTeinte[6], uTeinte[7], smoothstep(-10.0, -4.0, d.y)), smoothstep(-1.25 - 0.6 * soft, -1.25 + 0.6 * soft, edge));
    // The pupil, a little lighter toward the bottom. On an eye seen from the side it fades.
    vec2 k = d - vec2(0.0, -0.6);
    float hole = oval(k, vec2(1.75, 5.0));
    vec3 deep = mix(uTeinte[8], uTeinte[9], smoothstep(1.5, -3.0, k.y) * smoothstep(-0.3, -1.1, hole));
    return mix(c, deep, smoothstep(soft, -soft, hole) * mix(1.0, 0.80, far));
}

vec3 drawFeatures(vec3 skin, vec2 at, float pixel, out float drawn, out float gBright) {
    vec3 c = pow(max(skin * LIFT, vec3(0.0)), vec3(1.0 / 2.2));
    float side = at.x < 0.0 ? -1.0 : 1.0;
    drawn = 0.0; gBright = 0.0;
    // Where the drawing ends her place on it jumps, and everything would smear into that seam.
    if (pixel > 15.0) { return skin; }
    vec2 half_ = vec2(abs(at.x), at.y);
    float gPixel = max(pixel, 0.001);
    int eye = side > 0.0 ? 0 : 110;
    float uClosed = side > 0.0 ? uShut.x : uShut.y;
    if (uBehind >= 1.0 || half_.x > 70.0 || at.y < uBouche - 25.0 || at.y > 1526.0) { return skin; }
    // Warm cheeks.
    c = mix(c, vec3(0.9412, 0.5412, 0.4706), uBlush * exp(-dot((half_ - vec2(45.0, 1461.0)) / vec2(11.0, 6.0), (half_ - vec2(45.0, 1461.0)) / vec2(11.0, 6.0))));
    // From afar a line keeps the width of a pixel, or her mouth would fade away.
    float least = pixel * 0.9;

    // Beside her nose lies a leaf of shade, on the side away from the light, with a short stroke under it. As she turns it stays on the side that is seen.
    vec2 nose = vec2((at.x - 8.0 * clamp(uSlant.x, 0.0, 0.7)) / (1.0 + 0.8 * min(0.6, abs(uSlant.x))), at.y);
    float clear = 1.0 - smoothstep(1.06, 1.19, abs(uSlant.x));
    c = mix(c, vec3(0.9373, 0.7490, 0.7216), 0.95 * clear * smoothstep(0.35 + 0.5 * gPixel, -0.35 - 0.5 * gPixel, outlined(nose, 220, 8)));
    c = mix(c, vec3(0.3412, 0.2549, 0.2275), 0.90 * clear * cover(lashlet(vec2(at.x - 8.0 * clamp(uSlant.x, 0.0, 0.7), at.y), mix(vec2(-1.4, 1457.7), vec2(0.5, 1451.0), homme), mix(vec2(-0.2, 1455.0), vec2(0.4, 1441.4), homme), 0.85)));
    // Her mouth fades between the two strokes.
    c = mix(c, vec3(0.9137, 0.7176, 0.6627), 0.45 * smoothstep(1.0, 0.0, length((half_ - vec2(0.0, uBouche)) / vec2(5.0, 1.2))));
    float mouth = cover(brushed(half_, 228, 8, max(mix(vec3(0.5, 1.35, 0.9), vec3(1.25, 1.0, 0.6), homme), vec3(least)))) * max(homme, smoothstep(1.4, 4.6, half_.x)) * (1.0 - smoothstep(0.85, 1.15, -side * uSlant.x));
    mouth *= 1.0 - smoothstep(0.02, 0.10, uMouth);
    c = mix(c, mix(vec3(0.4902, 0.3529, 0.3137), vec3(0.2392, 0.1608, 0.1451), smoothstep(3.0, 9.0, half_.x)), mouth);
    if (uMouth > 0.02) {
        // An open mouth: dark inside, the tongue below, a strip of teeth above, and a brush line that is boldest at the upper lip.
        float d = outlined(at, 236, 24), soft = max(0.35, gPixel), top = uCurve[242].y, low = uCurve[254].y, in_ = cover(d);
        vec3 deep = mix(vec3(0.36, 0.11, 0.13), vec3(0.56, 0.20, 0.21), smoothstep(top, low, at.y));
        deep = mix(deep, vec3(0.88, 0.50, 0.48), smoothstep(soft, -soft, oval(at - vec2(0.0, low - 0.6), vec2(uCurve[247].x * 0.72, 0.52 * (top - low)))));
        float edge = 0.0; for (int i = 0; i < 11; i++) { vec2 a = uCurve[236 + i], b = uCurve[237 + i]; if (at.x >= min(a.x, b.x) && at.x <= max(a.x, b.x)) { edge = mix(a.y, b.y, (at.x - a.x) / (b.x - a.x + 1.0e-5)); } }
        deep = mix(deep, vec3(0.98, 0.97, 0.96), uTeeth * smoothstep(soft, -soft, edge - 0.24 * (top - low) - at.y));
        c = mix(c, deep, in_);
        float bold = cover(abs(d) - max(mix(0.45, 0.80, smoothstep(low, top, at.y)), 0.5 * gPixel)) * smoothstep(0.02, 0.10, uMouth);
        c = mix(c, vec3(0.30, 0.13, 0.12), bold); mouth = max(mouth, max(in_, bold));
    }
    float aside = max(0.0, uSide * side), browed = 0.95 * cover(brushed(half_ - vec2(0.0, 3.2 * aside), eye + 98, 12, max(mix(vec3(0.9, 3.0, 0.2), vec3(3.7, 4.3, 0.4), homme), vec3(least, least, 0.2))));
    c = mix(c, uSourcil, browed);
    drawn = max(mouth, browed);

    vec2 p = half_ - uOeil;
    if (abs(p.x) > 34.0 || p.y < -16.0 || p.y > 22.0) { return pow(c, vec3(2.2)) / mix(LIFT, LESS, drawn); }
    // The eye farther from the viewer hides its inner lashes behind the bridge of the nose, and its outer ones reach round the side of her face.
    // On the nearer eye they end sooner until the cheek is pressed back, or her temple would draw them out into a spike.
    float far = smoothstep(0.35, 0.75, -side * uSlant.x), near = smoothstep(0.10, 0.50, side * uSlant.x) * (1.0 - aside);
    vec2 reach = vec2(p.x + (0.45 * near - 0.22 * far) * max(0.0, p.x - 17.0), p.y);
    float opening = outlined(p, eye + 0, 32), lash = outlined(reach, eye + 32, 43);
    lash = min(lash, min(brushed(reach, eye + 75, 5, vec3(2.2, 1.4, 0.1)), brushed(reach, eye + 80, 5, vec3(2.8, 1.5, 0.1))));
    lash = min(lash, 1.5 * far + brushed(p, eye + 85, 5, vec3(1.8, 1.4, 0.1)));

    // Toward the nose the white has no line and ends a little softly.
    float loose = 0.5 * smoothstep(-10.0, -14.0, p.x) * smoothstep(1.0, -3.0, p.y);
    float open = clamp(0.5 - opening / (gPixel + loose), 0.0, 1.0) * smoothstep(1.0, 0.86, uClosed);
    // The white is the whitest thing on her: a little blue against the warmth of her skin. Under the lid lies a band of grey shade with a clear edge.
    float brim = 1.4 + 0.10 * p.x - 0.0095 * p.x * p.x + homme * (0.4 + 0.0055 * p.x * p.x) - 12.0 * uClosed + 4.4 * aside, soft = max(0.30, 0.7 * gPixel);
    vec3 ball = mix(vec3(0.9843, 0.9922, 1.0000), vec3(0.7255, 0.7216, 0.7843), smoothstep(-soft, soft, p.y - brim));
    float bright = 0.035;
    // The iris lies behind a clear dome, so it drifts toward whoever looks at her. The lights are reflections on the dome: they run across it as the view moves.
    // From the side it narrows to a slim oval, as eyes are drawn in profile.
    float slim = mix(1.0, 0.61 + 0.010 * clamp(p.y, -11.0, 8.0), aside);
    vec2 free = vec2(p.x * side / slim, p.y) - uGaze, deep = free - uSlant * vec2(1.1, 0.9), front = deep - uSlant * vec2(3.2, 2.4);
    vec2 grand = mix(vec2(10.4, 13.1), vec2(8.9, 9.6), homme), milieu = vec2(0.0, mix(1.4, -0.4, homme)); float k = mix(1.0, 0.76, homme), edge = oval(deep - milieu, grand * uIris), inside = cover(edge);
    ball = mix(ball, irisColor(mix(deep, (deep - milieu) * vec2(10.4, 13.1) / grand + vec2(0.0, 1.4), homme) / uIris, edge, far, gPixel), inside); bright *= 1.0 - inside;
    // Darkest right under the lashes. It is what makes the eye look set into her face.
    ball *= mix(vec3(1.0), vec3(0.70, 0.69, 0.76), smoothstep(-3.0, 2.0, p.y) * smoothstep(2.6, 0.0, lash));
    float spark = smoothstep(0.45, -0.45, oval(front - vec2(-6.3, 2.2) * mix(vec2(1.0), vec2(0.55, 0.6), homme), vec2(2.25, 1.85) * k));
    // Smaller ones sit near the rim and slide less, and each flares up from its own direction: that is what makes a wet eye glisten.
    vec2 mid = deep - uSlant * vec2(1.4, 1.0);
    float turn = uSlant.x * 5.2 + uSlant.y * 3.1;
    spark = max(spark, inside * (0.20 + 0.80 * pow(0.5 + 0.5 * sin(turn + 0.6), 2.0)) * smoothstep(0.35, -0.35, length(mid - vec2(5.6, -5.2) * k) - 1.15));
    spark = max(spark, inside * pow(0.5 + 0.5 * sin(turn * 1.4 + 2.6), 3.0) * smoothstep(0.3, -0.3, length(mid - vec2(-5.8, -4.6) * k) - 1.1));
    spark = max(spark, inside * pow(0.5 + 0.5 * sin(turn * 1.2 + 4.4), 3.0) * smoothstep(0.3, -0.3, length(mid - vec2(-3.0, -8.4) * k) - 0.95));
    // And the big one throws a glint when she is seen about 25 degrees from either side.
    float glint = sin(turn * 0.65); glint *= glint;
    spark = max(spark, min(1.0, 1.6 * glint * glint * star(front - vec2(-6.3, 2.2) * k, 9.5 * k)));
    ball = mix(ball, vec3(1.0), spark);
    gBright = max(bright, (0.35 + 0.35 * glint) * spark) * open;
    c = mix(c, ball, open);

    // The lower lid: a fine line, darkest under the iris and faint toward the nose, so that white never runs into skin; and three short lashes outside.
    float rim = 0.75, under = smoothstep(9.0, 5.0, abs(p.x - 0.5));
    float lower = cover(abs(opening - rim * 0.5) - max(rim * 0.5, 0.45 * gPixel)) * smoothstep(0.0, -3.0, p.y) * mix(0.22, 0.80, max(under, 0.7 * smoothstep(0.0, 9.0, p.x)));
    c = mix(c, mix(vec3(0.7804, 0.5608, 0.5020), vec3(0.4353, 0.3176, 0.2824), under), lower * (1.0 - uClosed)); gBright *= 1.0 - lower;
    // A red stroke at the outer corner, as foxes are painted on masks.
    c = mix(c, vec3(0.8118, 0.1843, 0.1725), (1.0 - homme) * 0.92 * cover(lashlet(p - vec2(0.0, 2.0 * aside), vec2(20.2, -3.2), vec2(27.4, 2.6), 3.0)) * (1.0 - far) * (1.0 - 0.6 * uClosed));
    vec2 w = p - vec2(0.0, 3.0 * aside);
    float ticks = min(lashlet(w, vec2(8.8, -10.8), vec2(10.0, -12.5), 1.35), min(lashlet(w, vec2(11.7, -9.4), vec2(13.5, -10.8), 1.25), lashlet(w, vec2(14.7, -6.9), vec2(16.3, -7.9), 1.1)));
    ticks = cover(ticks) * (1.0 - homme) * (1.0 - uClosed) * (1.0 - far);
    c = mix(c, vec3(0.1725, 0.1137, 0.1059), ticks);
    c = mix(c, vec3(0.3647, 0.2549, 0.2275), 0.90 * cover(brushed(p, eye + 90, 8, max(vec3(0.3, 1.15, 0.3), vec3(0.3, least, 0.3)))));
    // Near black, a little warmer at the outer point.
    float lashes = cover(lash);
    gBright *= 1.0 - lashes;
    c = mix(c, mix(vec3(0.0902, 0.0745, 0.1020), vec3(0.1686, 0.0784, 0.0706), smoothstep(3.0, -4.0, p.y) * smoothstep(12.0, 17.0, p.x) * (1.0 - uClosed)), lashes);
    drawn = max(drawn, max(max(open, ticks), lashes));
    return pow(c, vec3(2.2)) / mix(LIFT, LESS, drawn);
}

vec3 drawFace(vec3 skin, vec2 at, float pixel, out float drawn, out float gBright) {
    vec3 c = drawFeatures(skin, at, pixel, drawn, gBright);
    // From well to the side the far eye would show as a sliver past the bridge of her nose.
    float gone = at.x > 200.0 ? 0.0 : max(uBehind, smoothstep(0.74, 0.88, -sign(at.x) * uSide) * step(6.0, abs(at.x)));
    drawn *= 1.0 - gone; gBright *= 1.0 - gone;
    return mix(c, skin, gone);
}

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

void vertex() { paint_ = CUSTOM0; place = vec2(UV2.x, UV2.y + 1480.0); VERTEX -= uAhead * cheek(VERTEX, place); }
void fragment() {
    float drawn, bright, open = clamp(paint_.a - floor(paint_.a), 0.0, 0.249) * 4.0, pixel = 0.5 * (length(dFdx(place)) + length(dFdy(place)));
    vec3 c = drawFace(paint_.rgb, place, pixel, drawn, bright);
    // Bare skin is a little brighter lit than painted. Under her jaw and beside her fringe lies painted shade with a clear edge.
    c *= mix(vec3(1.0), vec3(1.24, 1.22, 1.24), 1.0 - 0.7 * drawn);
    float under = (0.80 - open) / 0.03;
    c *= mix(vec3(1.0), vec3(0.80, 0.65, 0.65), (1.0 - drawn) * clamp((under - 0.5) / max(fwidth(under), 1.0e-4) + 0.5, 0.0, 1.0));
    // Kept a little under white, hue and all, so that light has room.
    c *= 0.90 / max(0.90, dot(c, vec3(0.2126, 0.7152, 0.0722)));
    c *= mix(vec3(0.985, 0.955, 0.925), vec3(1.0), drawn); c *= 1.0 + bright; tone = mix(vec3(0.93, 0.80, 0.78), vec3(0.97, 0.93, 0.94), drawn);
    // Compatibility paints in screen colours, the other renderers in linear light.
    if (OUTPUT_IS_SRGB) { c = pow(c, vec3(1.0 / 2.2)); tone = pow(tone, vec3(1.0 / 2.2)); }
    ALBEDO = c;
}
void light() {
    // It is lit from wherever it is seen: no shadow cuts across her features.
    if (LIGHT_IS_DIRECTIONAL) { float lit = smoothstep(0.42, 0.56, dot(NORMAL, LIGHT) * 0.5 + 0.5); DIFFUSE_LIGHT += mix(tone, vec3(1.0), max(lit, 0.55)) * LIGHT_COLOR / PI; }
    else { DIFFUSE_LIGHT += 0.8 * ATTENUATION * LIGHT_COLOR / PI; }
}
