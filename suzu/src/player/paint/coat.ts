/**
 * Finer drawing on her skirt, sleeves, sash, ears and tail. See `toon` in ../toon.ts for what the two functions get.
 * models/outfit.ts and models/fox.ts leave in the uv: u is ten times the sheet plus the way round from 0 to 1; v is metres up from the hem (on the tail and
 * the ears the way along, 0 to 1). Sheets: 1 skirt, 2 sleeve, 3 tail, 4 ear, 5 sash. Below 0 a plain spot.
 */
export const PAINT = `
float gInk;
float cut(float d, float w) { return clamp(0.5 - d / max(w, 1.0e-5), 0.0, 1.0); }
/** Waves of the sea: rows of arches, each lying over the one above. In units of one arch's radius; gives how much of a spot is line. */
float waves(vec2 p, float w) {
    float row = floor(p.y * 2.0);
    for (float j = -2.0; j < 1.5; j += 1.0) {
        float r = row + j, shift = mod(r, 2.0), x = mod(p.x + shift + 1.0, 2.0) - 1.0, d = length(vec2(x, p.y - r * 0.5));
        if (d < 1.0) { float l = min(abs(d - 0.93), min(abs(d - 0.63), abs(d - 0.33))); return cut(l - 0.055, w); }
    }
    return 0.0;
}
vec3 decorate(vec3 base, float kind, out float drawn) {
    drawn = 0.0; gInk = 0.0;
    if (vArt.x < 0.0) { return base; }
    float sheet = floor(vArt.x / 10.0), a = vArt.x - sheet * 10.0, v = vArt.y, w = max(fwidth(v), 1.0e-5);
    vec3 gold = vec3(0.660, 0.350, 0.065), pale = vec3(0.120, 0.420, 0.400), c = base;
    if (sheet == 1.0 || sheet == 2.0) {
        float wide = sheet == 1.0 ? 1.0 : 0.40, r = 0.0125, count = floor(wide / r / 2.0 + 0.5) * 2.0;
        vec2 p = vec2(a * count, (v - 0.021) / r);
        float pw = max(length(fwidth(p)), 1.0e-4);
        if (pw > 1.0) { pw = 1.0; }
        float top = sheet == 1.0 ? 0.083 : 0.070, area = cut(0.021 - v, w) * cut(v - top - 0.007 * sin(a * 6.2832 * (sheet == 1.0 ? 7.0 : 3.0)), w);
        c = mix(c, base * 0.62, area);
        c = mix(c, pale, area * waves(p, pw) * mix(0.9, 0.35, smoothstep(0.10, 0.45, pw)));
        c = mix(c, gold, max(cut(abs(v - 0.0165) - 0.0032, w), cut(abs(v - 0.0085) - 0.0010, w)));
        if (sheet == 1.0) {
            // Each pleat has its crease, and a band of shade beside it.
            float t = fract(a * 22.0), wt = max(fwidth(a * 22.0), 1.0e-4); if (wt > 0.5) { wt = 0.5; }
            float reach = smoothstep(0.31, 0.24, v);
            c *= mix(1.0, 0.70, cut(0.80 - t, wt) * reach);
            c *= mix(1.0, 0.25, cut(abs(t - 0.80) - 0.012, wt) * reach);
        }
        // Tailoring: a stitched line over the border, one under the band, the seam down the sleeve, and the soft folds at the elbow.
        float n = sheet == 1.0 ? 150.0 : 60.0, dash = step(0.36, fract(a * n)) * clamp(1.6 - fwidth(a * n), 0.0, 1.0);
        c = mix(c, base * 1.9 + 0.02, 0.75 * dash * cut(abs(v - 0.0245) - 0.0007, w));
        if (sheet == 1.0) { c = mix(c, base * 1.9 + 0.02, 0.6 * dash * cut(abs(v - 0.262) - 0.0007, w)); }
        if (sheet == 2.0) {
            float wa = max(fwidth(a), 1.0e-5), along = step(0.36, fract(v * 210.0)) * clamp(1.6 - fwidth(v * 210.0), 0.0, 1.0), up = cut(0.024 - v, w);
            if (wa > 0.2) { wa = 0.2; }
            c *= mix(1.0, 0.42, up * cut(abs(a - 0.50) - 0.0022, wa));
            c = mix(c, base * 1.9 + 0.02, 0.6 * up * along * cut(abs(a - 0.512) - 0.0016, wa));
            for (float i = 0.0; i < 4.0; i += 1.0) {
                float mid = 0.12 + 0.25 * i, d = a - mid, high = 0.196 + 0.020 * sin(i * 2.4) + 0.05 * d * (mod(i, 2.0) < 0.5 ? 1.0 : -1.0) + 1.1 * d * d, half_ = 0.0026 * max(0.0, 1.0 - d * d / 0.0072);
                c *= mix(1.0, 0.66, cut(abs(v - high) - half_, w) * step(0.0001, half_));
                float low = a - (0.06 + 0.25 * i) - 0.05 * (v - 0.1), wide = 0.010 * smoothstep(0.155, 0.07, v) * smoothstep(0.024, 0.04, v);
                c *= mix(1.0, 0.76, cut(abs(low) - wide, wa) * step(0.0005, wide));
            }
            c = mix(c, gold, cut(0.334 - v, w));
        }
        return c;
    }
    if (sheet == 3.0) {
        // The tip is cream, with a ragged edge.
        float k = a * 11.0, tooth = abs(fract(k) - 0.5) * 2.0, edge = 0.66 + 0.10 * tooth + 0.03 * sin(floor(k) * 2.7);
        c = mix(c, vec3(0.880, 0.720, 0.560), cut(edge - v, w));
        return c;
    }
    if (sheet == 4.0) {
        // Outside russet with a dark tip; inside cream fur round a rosy hollow.
        if (a < 0.5) { return mix(c, vec3(0.085, 0.022, 0.018), smoothstep(0.70 - w, 0.70 + w, v + 0.05 * abs(fract(a * 14.0) - 0.5))); }
        float across = abs(a - 0.75) * 4.0, rag = 0.10 * abs(fract(v * 9.0) - 0.5), e = across + rag + 0.75 * v * v;
        c = mix(vec3(0.880, 0.700, 0.540), vec3(0.560, 0.200, 0.160), cut(e - 0.52, fwidth(e)));
        return mix(c, base, cut(0.88 - across - 0.12 * v, fwidth(across)));
    }
    if (sheet == 5.0) {
        float d = abs(fract(a * 30.0 + v * 26.0) - 0.5), e = abs(fract(a * 30.0 - v * 26.0) - 0.5), ww = max(fwidth(a * 30.0) + fwidth(v * 26.0), 1.0e-4);
        c = mix(c, base * 1.55, 0.8 * cut(min(d, e) - 0.035, ww) * clamp(1.4 - ww * 2.0, 0.0, 1.0));
        return c;
    }
    return c;
}
vec3 finish(vec3 c, vec3 base, float kind, float lit, vec3 n, vec3 v) {
    // Fur stays warm in its shade.
    if (kind > 2.5) { return c + base * vec3(0.20, 0.10, 0.0) * (1.0 - lit); }
    return c;
}
`;
