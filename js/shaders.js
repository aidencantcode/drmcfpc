// All GLSL lives here. Written for WebGL2 (three.js compiles ShaderMaterial as GLSL ES 3.00).

const COMMON = /* glsl */`
  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
  }
`;

const DEPTH = /* glsl */`
  uniform float uNear;
  uniform float uFar;
  float linZ(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
`;

// thin-lens circle of confusion, in full-resolution pixels (signed: + behind focus, − in front)
const COC = /* glsl */`
  uniform float uFocal;      // mm
  uniform float uApertureD;  // mm (focal / N)
  uniform float uFocus;      // mm
  uniform float uPxPerMm;    // sensor mm → pixels
  uniform float uMaxCoc;
  uniform float uCocBoost;
  float cocPx(float zMeters) {
    float z = zMeters * 1000.0;
    float c = uApertureD * uFocal * (z - uFocus) / (z * max(uFocus - uFocal, 1.0));
    return clamp(c * uPxPerMm * uCocBoost, -uMaxCoc, uMaxCoc);
  }
`;

export const FULLSCREEN_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/* ───────────────────────── scene: terrain ───────────────────────── */

export const TERRAIN_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const FOG_FUNC = /* glsl */`
  uniform vec3 uFogColor;
  uniform vec3 uFogSunColor;
  uniform vec3 uFogSunDir;
  uniform float uFogSun;
  uniform float uFogG;
  float hgPhase(float mu, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }
  vec3 fogColorFor(vec3 viewDir) {
    float mu = dot(viewDir, uFogSunDir);
    return uFogColor + uFogSunColor * uFogSun * 0.12 * hgPhase(mu, uFogG);
  }
`;

export const TERRAIN_FRAG = /* glsl */`
  ${COMMON}
  ${FOG_FUNC}
  uniform sampler2D map;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uSkyAmb;
  uniform vec3 uGroundAmb;
  uniform float uAmbient;
  uniform float uWrap;
  uniform float uAlbedo;
  uniform float uAlbedoSat;
  uniform sampler2D uShadowMap;
  uniform mat4 uShadowMatrix;
  uniform vec2 uShadowTexel;
  uniform float uShadowSoft;
  uniform float uShadowStrength;
  uniform float uFogDensity;
  uniform float uFogFalloff;
  uniform float uFogBase;
  uniform vec3 uLampPos[8];
  uniform vec3 uLampCol;
  uniform float uLampI;
  uniform float uLampRange;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;

  const vec2 PD[8] = vec2[8](
    vec2(-0.613, 0.617), vec2(0.170, -0.040), vec2(-0.299, -0.792), vec2(0.645, 0.493),
    vec2(-0.651, -0.118), vec2(0.421, -0.582), vec2(-0.054, 0.954), vec2(0.958, -0.104));

  float shadowAt(vec3 wp, float ndl) {
    vec4 sc = uShadowMatrix * vec4(wp, 1.0);
    vec3 p = sc.xyz / sc.w;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    float bias = 0.0012 + 0.003 * (1.0 - ndl);
    // smooth (non-dithered) PCF: dithering turns into dots once the paint filter clusters it
    float s = 0.0;
    for (int i = 0; i < 8; i++) s += step(p.z - bias, texture2D(uShadowMap, p.xy + PD[i] * uShadowTexel * uShadowSoft).r);
    s += step(p.z - bias, texture2D(uShadowMap, p.xy).r);
    return s / 9.0;
  }

  void main() {
    vec3 albedo = texture2D(map, vUv).rgb;
    float l = luma(albedo);
    // texels the bake missed come out black: fill them with a mossy mid-tone so they melt into the paint
    albedo = mix(vec3(0.16, 0.18, 0.11), albedo, smoothstep(0.004, 0.03, l));
    l = luma(albedo);
    albedo = mix(vec3(l), albedo, uAlbedoSat) * uAlbedo;
    // folded triangles from decimation are lit like their neighbours instead of going black
    vec3 n = normalize(vNormal);
    float ndl = dot(n, uSunDir);
    float diff = clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
    float sh = mix(1.0, shadowAt(vWorld + n * 0.12 + uSunDir * 0.05, max(ndl, 0.0)), uShadowStrength);
    vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5) * uAmbient;
    vec3 col = albedo * (amb + uSunColor * uSunIntensity * diff * sh);

    // house lights / lanterns: warm pools of light on nearby walls and ground
    if (uLampI > 0.0) {
      float lamp = 0.0;
      float r2 = uLampRange * uLampRange;
      for (int i = 0; i < 8; i++) {
        vec3 L = uLampPos[i] - vWorld;
        float d2 = dot(L, L);
        float att = 1.0 / (1.0 + d2 / r2); att *= att;
        lamp += att * clamp(dot(n, L * inversesqrt(d2 + 1e-4)) * 0.6 + 0.4, 0.0, 1.0);
      }
      col += albedo * uLampCol * uLampI * lamp;
    }

    // height fog (analytic integral of exp(-k·h) along the view ray) with sun in-scattering
    vec3 V = vWorld - cameraPosition;
    float dist = length(V);
    vec3 vd = V / dist;
    float k = uFogFalloff;
    float a = k * (vWorld.y - cameraPosition.y);
    float od = uFogDensity * exp(-k * (cameraPosition.y - uFogBase)) * dist * (abs(a) > 1e-3 ? (1.0 - exp(-a)) / a : 1.0);
    float T = exp(-od);
    col = col * T + fogColorFor(vd) * (1.0 - T);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/* ───────────────────────── sky dome ───────────────────────── */

export const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

export const SKY_FRAG = /* glsl */`
  ${COMMON}
  ${FOG_FUNC}
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform float uDip;
  uniform float uSpan;
  uniform float uGlowI;
  uniform float uGlowFall;
  uniform float uSunSize;
  uniform float uSunI;
  uniform float uExposure;
  uniform float uTime;
  uniform float uCloudOn;
  uniform float uCover;
  uniform float uSoft;
  uniform float uScale;
  uniform float uSpeed;
  uniform float uCloudOpacity;
  uniform float uLit;
  uniform float uRim;
  uniform vec3 uShade;
  // sea
  uniform float uSeaOn;
  uniform float uSeaLevel;
  uniform vec3 uSeaColor;
  uniform float uSeaScale;
  uniform float uSeaWaves;
  uniform float uSeaSpeed;
  uniform float uSeaGlint;
  uniform float uSeaSharp;
  uniform float uSeaSparkle;
  uniform float uSeaHaze;
  uniform float uBank;
  uniform float uBankH;
  uniform vec3 uBankColor;
  uniform float uSeaTime;
  uniform float uMoon;
  varying vec3 vDir;

  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
    return s;
  }

  // gradient + horizon glow + mie around the sun (no clouds): also what the sea reflects
  vec3 skyBase(vec3 d, float h) {
    float mu = dot(d, uSunDir);
    vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55));
    vec2 dh = normalize(d.xz + 1e-5), sh = normalize(uSunDir.xz + 1e-5);
    float azc = dot(dh, sh) * 0.5 + 0.5;
    float band = exp(-max(h, 0.0) * uGlowFall);
    col += uGlow * uGlowI * band * (0.1 + 0.9 * pow(azc, 9.0));
    col += uSunColor * uGlowI * (pow(max(mu, 0.0), 60.0) * 0.9 + pow(max(mu, 0.0), 600.0) * 3.0);
    return col;
  }

  // the sea lives in a frame whose horizon is the dipped horizon: rotate elevations by -e0
  vec3 tilt(vec3 v, float e) {
    float el = asin(clamp(v.y, -1.0, 1.0)) + e;
    vec2 a = normalize(v.xz + 1e-6);
    return vec3(a.x * cos(el), sin(el), a.y * cos(el));
  }

  float waveH(vec2 q, float t) {
    float w = sin(dot(q, vec2(0.80, 0.60)) * 1.0 + t * 1.1) * 0.50;
    w += sin(dot(q, vec2(-0.45, 0.89)) * 1.7 + t * 1.6) * 0.30;
    w += sin(dot(q, vec2(0.97, -0.24)) * 2.9 + t * 2.3) * 0.15;
    w += vnoise(q * 2.3 + vec2(t * 0.4, -t * 0.3)) * 0.55;
    w += vnoise(q * 5.3 - vec2(t * 0.8, t * 0.5)) * 0.22;
    return w;
  }

  void main() {
    vec3 d = normalize(vDir);
    // sky height measured from the (dipped) horizon, scaled to the visible span of sky
    float h = (asin(clamp(d.y, -1.0, 1.0)) - uDip) / uSpan;
    float mu = dot(d, uSunDir);

    vec3 col = skyBase(d, h);

    // below the (dipped) horizon the sky becomes the same fog the terrain fades into
    col = mix(col, fogColorFor(d), smoothstep(0.02, -0.12, h));

    float occ = 0.0;
    if (uCloudOn > 0.5 && h > -0.03) {
      vec2 p = d.xz / (max(h, 0.0) * 0.6 + 0.12) * uScale * 1.1 + uTime * uSpeed * vec2(1.0, 0.3);
      float n = fbm(p);
      float c = smoothstep(1.0 - uCover, 1.0 - uCover + uSoft, n);
      c *= smoothstep(-0.04, 0.06, h);
      vec2 toSun = normalize(uSunDir.xz + 1e-5) * 0.09;
      float n2 = fbm(p + toSun);
      float lit = clamp(0.55 + (n - n2) * 4.0, 0.0, 1.0);
      vec3 cc = mix(uShade, uSunColor * uLit * 0.35, lit * lit);
      float edge = clamp(c * (1.0 - c) * 4.0, 0.0, 1.0);
      cc += uSunColor * uRim * edge * (pow(max(mu, 0.0), 5.0) + 0.06);
      cc = mix(cc, col, (1.0 - smoothstep(0.0, 0.3, h)) * 0.35);
      occ = c * uCloudOpacity;
      col = mix(col, cc, occ);
    }
    float disc = smoothstep(cos(uSunSize), cos(uSunSize * 0.6), mu);
    if (uMoon > 0.0) {
      // full moon: crisp limb, dark maria, craters, a soft halo in the night haze
      float md = smoothstep(cos(uSunSize), cos(uSunSize * 0.965), mu);
      vec3 tx = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
      vec3 ty = cross(tx, uSunDir);
      vec2 mp = vec2(dot(d, tx), dot(d, ty)) / sin(uSunSize);
      float maria = fbm(mp * 1.6 + 3.7);
      float crater = vnoise(mp * 8.0 + 1.3);
      float limb = sqrt(max(1.0 - dot(mp, mp), 0.0));
      float surf = (1.0 - 0.42 * smoothstep(0.42, 0.68, maria)) * (0.86 + 0.14 * crater) * (0.8 + 0.2 * limb);
      disc = mix(disc, md * surf, uMoon);
      float ang = sqrt(max(2.0 * (1.0 - mu), 0.0));
      col += uSunColor * uMoon * (0.5 * exp(-ang / (uSunSize * 2.2)) + 0.12 * exp(-ang / (uSunSize * 9.0))) * (1.0 - md);
    }
    col += uSunColor * uSunI * disc * (1.0 - occ * 0.92);

    // ── sea: an infinite plane under the dipped horizon, seen through the valley ──
    float e0 = uDip + uSeaLevel;
    vec3 dS = tilt(d, -e0);                       // view ray in the sea frame (sea plane: y = 0, camera height 1)
    vec3 sunS = tilt(uSunDir, -e0);
    float elS = asin(clamp(dS.y, -1.0, 1.0));
    if (uSeaOn > 0.5 && dS.y < 0.0) {
      float dist = 1.0 / max(-dS.y, 1e-4);        // distance in camera heights
      vec2 pos = dS.xz * dist;
      vec2 q = pos * uSeaScale;
      float t = uSeaTime * uSeaSpeed;
      float eps = 0.06;
      float w0 = waveH(q, t);
      vec2 g = vec2(waveH(q + vec2(eps, 0.0), t) - w0, waveH(q + vec2(0.0, eps), t) - w0) / eps;
      float amp = uSeaWaves / (1.0 + dist * 0.025);  // far waves blur into a calm sheen
      vec3 n = normalize(vec3(-g.x * amp, 1.0, -g.y * amp));
      vec3 r = reflect(dS, n); r.y = abs(r.y);
      vec3 rw = tilt(r, e0);
      vec3 refl = skyBase(rw, (asin(clamp(rw.y, -1.0, 1.0)) - uDip) / uSpan);
      float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(-dS, n), 0.0, 1.0), 5.0);
      vec3 sea = mix(uSeaColor, refl, fres);
      // sun glint: the tight specular plus a glitter path of sparkles that dance with the waves
      float rs = max(dot(r, sunS), 0.0);
      float spec = pow(rs, uSeaSharp);
      float path = pow(rs, uSeaSharp * 0.06);
      float sp = smoothstep(0.78, 0.98, vnoise(q * 7.0 + vec2(t * 3.1, -t * 2.3)) * vnoise(q * 13.0 - t * 2.0) * 1.6);
      float sunUp = smoothstep(-0.02, 0.03, sunS.y);
      vec3 glint = uSunColor * uSeaGlint * sunUp * (spec + sp * path * uSeaSparkle);
      float haze = 1.0 - exp(-dist * uSeaHaze);
      sea = mix(sea, fogColorFor(d), haze) + glint * (1.0 - haze * 0.7);
      col = sea;
    }

    // ── distant fog bank sitting on the water: broken billows the sun shines through ──
    if (uBank > 0.0) {
      float az = atan(d.x, d.z);
      float y = elS / uBankH;
      float prof = y >= 0.0 ? exp(-y * y * 2.2) : exp(y * 1.6);
      float bn = fbm(vec2(az * 22.0 + uTime * 0.006, y * 1.4 - uTime * 0.01));
      float bn2 = vnoise(vec2(az * 70.0, y * 3.0) + uTime * 0.02);
      float dens = prof * smoothstep(0.3, 0.8, bn * 0.85 + bn2 * 0.25 + prof * 0.15) * uBank;
      vec3 bankCol = mix(fogColorFor(d), uBankColor, 0.5) + uSunColor * uGlowI * (pow(max(mu, 0.0), 12.0) * 1.6 + pow(max(mu, 0.0), 200.0) * 4.0);
      col = mix(col, bankCol, clamp(dens, 0.0, 0.94));
    }

    gl_FragColor = vec4(col * uExposure, 1.0);
  }
`;

/* PNG cloud card: lit like a translucent volume, with silver lining toward the sun */
export const CARD_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vDir;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vDir = w.xyz - cameraPosition;
    vec4 p = projectionMatrix * viewMatrix * w;
    gl_Position = p.xyww;
  }
`;
export const CARD_FRAG = /* glsl */`
  ${FOG_FUNC}
  uniform sampler2D map;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uShade;
  uniform float uOpacity;
  uniform float uBright;
  uniform float uRim;
  uniform float uHaze;
  uniform float uDip;
  varying vec2 vUv;
  varying vec3 vDir;
  void main() {
    vec4 t = texture2D(map, vUv);
    vec3 d = normalize(vDir);
    float mu = dot(d, uSunDir);
    float lum = dot(t.rgb, vec3(0.3333));
    vec3 col = mix(uShade, uSunColor * 0.45, lum) * uBright * (0.6 + 0.8 * lum);
    float edge = smoothstep(0.0, 0.5, t.a) * (1.0 - smoothstep(0.5, 1.0, t.a));
    col += uSunColor * uRim * edge * (pow(max(mu, 0.0), 4.0) * 2.0 + 0.1);
    float h = d.y - sin(uDip);
    col = mix(col, fogColorFor(d), uHaze * (1.0 - smoothstep(0.0, 0.3, h)));
    gl_FragColor = vec4(col, t.a * uOpacity);
  }
`;

/* ───────────────────────── painterly ───────────────────────── */

// structure tensor (Sobel) on tone-compressed colour
export const TENSOR_FRAG = /* glsl */`
  uniform sampler2D tInput;
  uniform vec2 uTexel;
  varying vec2 vUv;
  vec3 S(float x, float y) { vec3 c = texture2D(tInput, vUv + vec2(x, y) * uTexel).rgb; return c / (1.0 + c); }
  void main() {
    vec3 a = S(-1.0, -1.0), b = S(0.0, -1.0), c = S(1.0, -1.0);
    vec3 d = S(-1.0, 0.0), f = S(1.0, 0.0);
    vec3 g = S(-1.0, 1.0), h = S(0.0, 1.0), i = S(1.0, 1.0);
    vec3 gx = (c + 2.0 * f + i - a - 2.0 * d - g) * 0.25;
    vec3 gy = (g + 2.0 * h + i - a - 2.0 * b - c) * 0.25;
    gl_FragColor = vec4(dot(gx, gx), dot(gy, gy), dot(gx, gy), 1.0);
  }
`;

export const BLUR9_FRAG = /* glsl */`
  uniform sampler2D tInput;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tInput, vUv) * 0.2270270270;
    c += (texture2D(tInput, vUv + uDir * 1.3846153846) + texture2D(tInput, vUv - uDir * 1.3846153846)) * 0.3162162162;
    c += (texture2D(tInput, vUv + uDir * 3.2307692308) + texture2D(tInput, vUv - uDir * 3.2307692308)) * 0.0702702703;
    gl_FragColor = c;
  }
`;

// Anisotropic Kuwahara with polynomial weighting (Kyprianidis et al. 2011), 8 sectors.
export const KUWAHARA_FRAG = /* glsl */`
  uniform sampler2D tInput;
  uniform sampler2D tTensor;
  uniform vec2 uTexel;
  uniform float uRadius;
  uniform float uSpacing;
  uniform float uQ;
  uniform float uHardness;
  uniform float uAlpha;
  uniform float uZeroCross;
  uniform float uZeta;
  varying vec2 vUv;

  void main() {
    vec3 t = texture2D(tTensor, vUv).xyz;
    float E = t.x, G = t.y, F = t.z;
    float D = sqrt(max((E - G) * (E - G) + 4.0 * F * F, 0.0));
    float l1 = 0.5 * (E + G + D), l2 = 0.5 * (E + G - D);
    vec2 v0 = vec2(l1 - E, -F);
    vec2 dir = length(v0) > 1e-8 ? normalize(v0) : vec2(0.0, 1.0);
    float phi = -atan(dir.y, dir.x);
    float A = (l1 + l2 > 1e-8) ? (l1 - l2) / (l1 + l2) : 0.0;

    float r = uRadius;
    float a = r * clamp((uAlpha + A) / uAlpha, 0.1, 2.0);
    float b = r * clamp(uAlpha / (uAlpha + A), 0.1, 2.0);
    float cp = cos(phi), sp = sin(phi);
    mat2 R = mat2(cp, sp, -sp, cp);
    mat2 S = mat2(0.5 / a, 0.0, 0.0, 0.5 / b);
    mat2 SR = S * R;
    int maxX = int(sqrt(a * a * cp * cp + b * b * sp * sp));
    int maxY = int(sqrt(a * a * sp * sp + b * b * cp * cp));

    float zeta = uZeta;
    float sinZ = sin(uZeroCross);
    float eta = (zeta + cos(uZeroCross)) / (sinZ * sinZ);

    vec4 m[8]; vec3 s[8];
    for (int k = 0; k < 8; k++) { m[k] = vec4(0.0); s[k] = vec3(0.0); }

    for (int y = -maxY; y <= maxY; y++) {
      for (int x = -maxX; x <= maxX; x++) {
        vec2 v = SR * vec2(float(x), float(y));
        if (dot(v, v) > 0.25) continue;
        vec3 c = textureLod(tInput, vUv + vec2(float(x), float(y)) * uTexel * uSpacing, 0.0).rgb;
        c = clamp(c / (1.0 + c), 0.0, 1.0);
        float w[8]; float sum = 0.0, z, vxx, vyy;
        vxx = zeta - eta * v.x * v.x; vyy = zeta - eta * v.y * v.y;
        z = max(0.0,  v.y + vxx); w[0] = z * z; sum += w[0];
        z = max(0.0, -v.x + vyy); w[2] = z * z; sum += w[2];
        z = max(0.0, -v.y + vxx); w[4] = z * z; sum += w[4];
        z = max(0.0,  v.x + vyy); w[6] = z * z; sum += w[6];
        v = 0.70710678 * vec2(v.x - v.y, v.x + v.y);
        vxx = zeta - eta * v.x * v.x; vyy = zeta - eta * v.y * v.y;
        z = max(0.0,  v.y + vxx); w[1] = z * z; sum += w[1];
        z = max(0.0, -v.x + vyy); w[3] = z * z; sum += w[3];
        z = max(0.0, -v.y + vxx); w[5] = z * z; sum += w[5];
        z = max(0.0,  v.x + vyy); w[7] = z * z; sum += w[7];
        float g = exp(-3.125 * dot(v, v)) / max(sum, 1e-6);
        for (int k = 0; k < 8; k++) { float wk = w[k] * g; m[k] += vec4(c * wk, wk); s[k] += c * c * wk; }
      }
    }
    vec4 o = vec4(0.0);
    for (int k = 0; k < 8; k++) {
      if (m[k].w <= 0.0) continue;
      vec3 mean = m[k].rgb / m[k].w;
      vec3 var = abs(s[k] / m[k].w - mean * mean);
      float sigma2 = var.r + var.g + var.b;
      float wk = 1.0 / (1.0 + pow(uHardness * 1000.0 * sigma2, 0.5 * uQ));
      o += vec4(mean * wk, wk);
    }
    vec3 res = o.w > 0.0 ? o.rgb / o.w : texture2D(tInput, vUv).rgb / (1.0 + texture2D(tInput, vUv).rgb);
    res = min(res, vec3(0.996));
    gl_FragColor = vec4(res / (1.0 - res), 1.0);
  }
`;

// Flow-aligned brush pass (inspired by line-integral-convolution stroke renderers):
// smears colour along the edge-tangent field, adds bristle streaks, impasto relief and canvas weave.
export const BRUSH_FRAG = /* glsl */`
  ${COMMON}
  uniform sampler2D tPaint;
  uniform sampler2D tScene;
  uniform sampler2D tTensor;
  uniform vec2 uTexel;
  uniform vec2 uRes;
  uniform float uStep;
  uniform float uSmear;
  uniform float uRelief;
  uniform float uBristle;
  uniform float uCanvas;
  uniform float uStrength;
  uniform float uCssScale;
  varying vec2 vUv;

  vec2 flowAt(vec2 uv) {
    vec3 t = texture2D(tTensor, uv).xyz;
    float E = t.x, G = t.y, F = t.z;
    float l1 = 0.5 * (E + G + sqrt(max((E - G) * (E - G) + 4.0 * F * F, 0.0)));
    vec2 v = vec2(l1 - E, -F);
    float L = length(v);
    return L > 1e-7 ? v / L : vec2(1.0, 0.0);
  }
  vec2 flowAtLod(vec2 uv) {
    vec3 t = textureLod(tTensor, uv, 0.0).xyz;
    float E = t.x, G = t.y, F = t.z;
    float l1 = 0.5 * (E + G + sqrt(max((E - G) * (E - G) + 4.0 * F * F, 0.0)));
    vec2 v = vec2(l1 - E, -F);
    float L = length(v);
    return L > 1e-7 ? v / L : vec2(1.0, 0.0);
  }
  vec3 tc(vec3 c) { return c / (1.0 + c); }

  void main() {
    vec3 base = texture2D(tPaint, vUv).rgb;
    vec2 d0 = flowAt(vUv);
    vec3 col = base;
    #if LIC_STEPS > 0
      vec3 acc = base; float wsum = 1.0;
      for (int side = 0; side < 2; side++) {
        vec2 p = vUv; vec2 d = side == 0 ? d0 : -d0;
        for (int i = 1; i <= LIC_STEPS; i++) {
          vec2 nd = flowAtLod(p);
          if (dot(nd, d) < 0.0) nd = -nd;
          d = nd;
          p += d * uTexel * uStep;
          vec3 sc = textureLod(tPaint, p, 0.0).rgb;
          vec3 dc = tc(sc) - tc(base);
          // edge-aware: stop the stroke from dragging colour across hard edges
          float w = (0.5 + 0.5 * cos(3.14159 * float(i) / float(LIC_STEPS + 1))) * exp(-dot(dc, dc) * 18.0);
          acc += sc * w; wsum += w;
        }
      }
      col = mix(base, acc / wsum, uSmear);
    #endif

    // bristle streaks in flow-aligned coordinates
    vec2 px = vUv * uRes / uCssScale;
    vec2 nd = vec2(-d0.y, d0.x);
    float u = dot(px, d0), v = dot(px, nd);
    float br = vnoise(vec2(u / 14.0, v / 1.3)) * 0.65 + vnoise(vec2(u / 5.0, v / 0.7) + 17.0) * 0.35 - 0.5;

    // impasto relief: light from the upper left over luminance + bristle height
    float hC = luma(tc(col)) + br * uBristle * 0.12;
    float hx = luma(tc(texture2D(tPaint, vUv + vec2(uTexel.x, 0.0)).rgb));
    float hy = luma(tc(texture2D(tPaint, vUv + vec2(0.0, uTexel.y)).rgb));
    float shade = 1.0 + uRelief * ((hC - hx) - (hC - hy)) * 3.0 + br * uBristle * 0.18;

    // canvas weave
    vec2 cw = px * 1.15;
    float weave = sin(cw.x) * sin(cw.y) * 0.5 + (vnoise(px * 0.6) - 0.5) * 0.6;
    col *= shade * (1.0 + uCanvas * 0.18 * weave);

    vec3 photo = texture2D(tScene, vUv).rgb;
    gl_FragColor = vec4(mix(photo, max(col, 0.0), uStrength), 1.0);
  }
`;

/* ───────────────────────── god rays ───────────────────────── */

export const RAYMASK_FRAG = /* glsl */`
  ${COMMON}
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uSun;
  uniform float uAspect;
  uniform float uThreshold;
  uniform float uRadius;
  uniform float uAllDepth;   // 1 = every bright pixel casts rays (studio: light through the blinds), 0 = sky only
  varying vec2 vUv;
  void main() {
    float d = texture2D(tDepth, vUv).r;
    float sky = max(step(0.99999, d), uAllDepth);
    vec3 c = texture2D(tColor, vUv).rgb;
    float l = luma(c);
    float m = max(l - uThreshold, 0.0) / (1.0 + l);
    vec2 dv = (vUv - uSun) * vec2(uAspect, 1.0);
    float fall = pow(clamp(1.0 - length(dv) / uRadius, 0.0, 1.0), 2.0);
    gl_FragColor = vec4(c / (1.0 + l) * m * sky * fall * 4.0, 1.0);
  }
`;

export const RAYBLUR_FRAG = /* glsl */`
  ${COMMON}
  uniform sampler2D tInput;
  uniform vec2 uSun;
  uniform float uDensity;
  uniform float uDecay;
  uniform float uSeed;
  varying vec2 vUv;
  void main() {
    vec2 delta = (vUv - uSun) * uDensity / float(RAY_SAMPLES);
    vec2 uv = vUv - delta * ign(gl_FragCoord.xy + uSeed);
    float illum = 1.0, wsum = 0.0;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < RAY_SAMPLES; i++) {
      uv -= delta;
      acc += textureLod(tInput, uv, 0.0).rgb * illum;
      wsum += illum;
      illum *= uDecay;
    }
    gl_FragColor = vec4(acc / wsum * 2.0, 1.0);
  }
`;

/* ───────────────────────── depth of field ───────────────────────── */

export const DOFPREP_FRAG = /* glsl */`
  ${DEPTH}
  ${COC}
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tColor, vUv).rgb;
    float d0 = texture2D(tDepth, vUv + vec2(-0.5, -0.5) * uTexel).r;
    float d1 = texture2D(tDepth, vUv + vec2( 0.5, -0.5) * uTexel).r;
    float d2 = texture2D(tDepth, vUv + vec2(-0.5,  0.5) * uTexel).r;
    float d3 = texture2D(tDepth, vUv + vec2( 0.5,  0.5) * uTexel).r;
    float dn = min(min(d0, d1), min(d2, d3));
    gl_FragColor = vec4(c, cocPx(linZ(dn)));
  }
`;

// single-pass scatter-as-gather bokeh (after D. Gustafsson), golden-angle spiral
export const DOFGATHER_FRAG = /* glsl */`
  ${COMMON}
  uniform sampler2D tPrep;
  uniform vec2 uTexel;
  uniform float uMaxCoc;
  uniform float uRadScale;
  varying vec2 vUv;
  void main() {
    vec4 c0 = texture2D(tPrep, vUv);
    float cc = c0.a;
    float centerSize = abs(cc) * 0.5;
    vec3 col = c0.rgb; float tot = 1.0;
    float radius = uRadScale;
    float ang = 0.0;
    float maxR = uMaxCoc * 0.5;
    float fg = 0.0;
    for (int i = 0; i < DOF_SAMPLES; i++) {
      if (radius >= maxR) break;
      vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uTexel * radius;
      vec4 s = textureLod(tPrep, tc, 0.0);
      float ss = abs(s.a) * 0.5;
      if (s.a > cc) ss = clamp(ss, 0.0, centerSize * 2.0);
      float m = smoothstep(radius - 0.5, radius + 0.5, ss);
      col += mix(col / tot, s.rgb, m);
      tot += 1.0;
      if (s.a < cc - 0.5) fg = max(fg, ss * m);
      radius += uRadScale / radius;
      ang += 2.39996323;
    }
    gl_FragColor = vec4(col / tot, max(centerSize, fg) * 2.0);
  }
`;

/* ───────────────────────── bloom / halation pyramid ───────────────────────── */

export const PREFILTER_FRAG = /* glsl */`
  uniform sampler2D tInput;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tInput, vUv).rgb;
    float br = max(c.r, max(c.g, c.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = soft * soft / (4.0 * uKnee + 1e-5);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-5);
    gl_FragColor = vec4(min(c * contrib, vec3(60.0)), 1.0);
  }
`;

export const DOWN_FRAG = /* glsl */`
  uniform sampler2D tInput;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 s = texture2D(tInput, vUv).rgb * 4.0;
    s += texture2D(tInput, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
    s += texture2D(tInput, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
    s += texture2D(tInput, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
    s += texture2D(tInput, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
    gl_FragColor = vec4(s / 8.0, 1.0);
  }
`;

export const UP_FRAG = /* glsl */`
  uniform sampler2D tLow;
  uniform sampler2D tHigh;
  uniform vec2 uTexel;
  uniform float uRadius;
  varying vec2 vUv;
  void main() {
    vec3 s = texture2D(tLow, vUv).rgb * 4.0;
    s += (texture2D(tLow, vUv + vec2(-1.0, 0.0) * uTexel).rgb + texture2D(tLow, vUv + vec2(1.0, 0.0) * uTexel).rgb
        + texture2D(tLow, vUv + vec2(0.0, -1.0) * uTexel).rgb + texture2D(tLow, vUv + vec2(0.0, 1.0) * uTexel).rgb) * 2.0;
    s += texture2D(tLow, vUv + vec2(-1.0, -1.0) * uTexel).rgb + texture2D(tLow, vUv + vec2(1.0, -1.0) * uTexel).rgb
       + texture2D(tLow, vUv + vec2(-1.0, 1.0) * uTexel).rgb + texture2D(tLow, vUv + vec2(1.0, 1.0) * uTexel).rgb;
    gl_FragColor = vec4(texture2D(tHigh, vUv).rgb + s / 16.0 * uRadius, 1.0);
  }
`;

/* ───────────────────────── final: optics + film ───────────────────────── */

export const FINAL_FRAG = /* glsl */`
  ${COMMON}
  ${DEPTH}
  ${COC}
  uniform sampler2D tSharp;
  uniform sampler2D tBokeh;
  uniform sampler2D tDepth;
  uniform sampler2D tRays;
  uniform sampler2D tBloom;
  uniform sampler2D tHal;
  uniform sampler2D tHal2;
  uniform float uHalRadius;
  uniform sampler2D tCore;
  uniform sampler2D tDebug;
  uniform int uView;
  uniform vec2 uRes;
  uniform float uSeed;
  uniform float uDofOn;
  uniform float uSharpBias;
  uniform vec3 uRaysColor;
  uniform float uRays;
  uniform float uBloom;
  uniform float uBloomNorm;
  uniform float uHal;
  uniform float uHalEdge;
  uniform vec3 uHalColor;
  uniform float uExposure;
  uniform vec3 uWB;
  uniform float uContrast;
  uniform float uSat;
  uniform float uCross;
  uniform float uToe;
  uniform float uShoulder;
  uniform float uBlack;
  uniform float uSplit;
  uniform float uFade;
  uniform vec3 uShadowTint;
  uniform vec3 uHighTint;
  uniform float uBW;
  uniform float uGrain;
  uniform float uGrainSize;
  uniform float uGrainColor;
  uniform float uVignette;
  uniform float uOptical;
  uniform float uCA;
  uniform vec2 uWeave;
  uniform float uFlicker;
  uniform float uFovHalf;
  uniform float uApertureN;
  varying vec2 vUv;

  float sig(float x, float k) { float t = x * k; return 0.5 + 0.5 * t / sqrt(1.0 + t * t); }

  vec3 filmCurve(vec3 lin) {
    // stops relative to 18% grey
    vec3 x = log2(max(lin, vec3(1e-5))) - log2(0.18);
    // dye-layer crosstalk: push channels apart in log space (film's characteristic colour separation)
    float m = (x.r + x.g + x.b) / 3.0;
    x = m + (x - m) * (1.0 + uCross);
    // per-layer gamma: blue layer slightly softer → cool shadows, warm highlights
    x *= uContrast * vec3(1.03, 1.0, 0.92);
    x += 0.12;
    float kT = 0.30 * (1.0 + uToe * 2.0);
    float kS = 0.26 / max(uShoulder, 0.3);
    return vec3(
      sig(x.r, x.r < 0.0 ? kT : kS),
      sig(x.g, x.g < 0.0 ? kT : kS),
      sig(x.b, x.b < 0.0 ? kT : kS));
  }

  void main() {
    vec2 uv = vUv + uWeave;

    if (uView == 1) { vec3 c = texture2D(tDebug, vUv).rgb; gl_FragColor = vec4(pow(c / (1.0 + c), vec3(1.0 / 2.2)), 1.0); return; }
    if (uView == 2) {
      float coc = cocPx(linZ(texture2D(tDepth, vUv).r)) / uMaxCoc;
      gl_FragColor = vec4(max(-coc, 0.0), 1.0 - abs(coc), max(coc, 0.0), 1.0); return;
    }
    if (uView == 3) { vec3 t = texture2D(tDebug, vUv).xyz; gl_FragColor = vec4(sqrt(abs(t)) * 4.0, 1.0); return; }

    // lateral chromatic aberration
    vec2 cd = (uv - 0.5) * uCA * 0.006;
    vec3 sharp = vec3(texture2D(tSharp, uv - cd).r, texture2D(tSharp, uv).g, texture2D(tSharp, uv + cd).b);

    float coc = cocPx(linZ(texture2D(tDepth, uv).r));
    vec4 bk = texture2D(tBokeh, uv);
    float blend = smoothstep(uSharpBias, uSharpBias + 1.6, max(abs(coc), bk.a));
    vec3 col = mix(sharp, bk.rgb, uDofOn * blend);

    col += texture2D(tRays, uv).rgb * uRaysColor * uRays;
    col += texture2D(tBloom, uv).rgb * uBloom * uBloomNorm;
    // halation: light scattered back through the red layer → warm halo that hugs bright edges
    vec3 hal = mix(texture2D(tHal, uv).rgb, texture2D(tHal2, uv).rgb, uHalRadius);
    vec3 core = texture2D(tCore, uv).rgb;
    float halL = luma(max(hal - core * uHalEdge, 0.0));
    col += uHalColor * halL * uHal;

    col *= uExposure * uWB;
    col *= 1.0 + uFlicker * (hash12(vec2(uSeed, 7.0)) - 0.5) * 2.0;

    // optics: cos⁴ falloff from the field angle + mechanical vignetting at wide apertures
    float aspect = uRes.x / uRes.y;
    vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
    float r = length(q) / length(vec2(aspect, 1.0) * 0.5);
    float cos4 = pow(cos(r * uFovHalf), 4.0);
    float mech = 1.0 - smoothstep(0.55, 1.3, r) * clamp(2.8 / uApertureN, 0.0, 1.0) * 0.55;
    col *= mix(1.0, cos4 * mech, uOptical);
    col *= 1.0 - uVignette * smoothstep(0.3, 1.15, r) * 0.85;

    if (uBW > 0.5) col = vec3(dot(col, vec3(0.34, 0.56, 0.10)));
    vec3 y = filmCurve(col);

    float L = luma(y);
    vec3 st = uShadowTint / max(luma(uShadowTint), 1e-3);
    vec3 ht = uHighTint / max(luma(uHighTint), 1e-3);
    y = mix(y, y * st, uSplit * pow(1.0 - L, 2.0));
    y = mix(y, y * ht, uSplit * L * L * 0.7);
    L = luma(y);
    y = mix(vec3(L), y, uSat);
    y = y * (1.0 - uBlack) + uBlack;
    y = mix(y, 0.5 + (y - 0.5) * 0.82 + vec3(0.02, 0.015, 0.0), uFade);

    // grain: two octaves of animated value noise, strongest in the mid-tones
    vec2 gp = gl_FragCoord.xy / uGrainSize;
    vec3 ofs = vec3(0.0, 37.1, 71.7) + uSeed * 13.17;
    vec3 n3 = vec3(vnoise(gp + ofs.x), vnoise(gp + ofs.y), vnoise(gp + ofs.z)) - 0.5;
    n3 += (vec3(vnoise(gp * 2.3 + ofs.y), vnoise(gp * 2.3 + ofs.z), vnoise(gp * 2.3 + ofs.x)) - 0.5) * 0.6;
    vec3 g = mix(vec3(n3.g), n3, uGrainColor);
    float wL = pow(clamp(L * (1.0 - L) * 4.0, 0.0, 1.0), 0.65) * 0.85 + 0.15 * (1.0 - L);
    y += g * uGrain * wL * 0.2;

    y += (hash12(gl_FragCoord.xy + uSeed) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(y, 0.0, 1.0), 1.0);
  }
`;

/* ───────────────────────── utility ───────────────────────── */

export const PICK_FRAG = /* glsl */`
  ${DEPTH}
  uniform sampler2D tDepth;
  uniform vec2 uPoint;
  varying vec2 vUv;
  void main() {
    float z = linZ(texture2D(tDepth, uPoint).r);
    float v = clamp(z / 2000.0, 0.0, 0.999999);
    vec4 enc = fract(v * vec4(1.0, 255.0, 65025.0, 16581375.0));
    enc -= enc.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
    gl_FragColor = enc;
  }
`;

export const DUST_VERT = /* glsl */`
  ${COC}
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec3 uBox;
  uniform vec3 uSunDir;
  uniform float uSize;
  uniform float uDpr;
  varying float vAlpha;
  varying float vZ;
  void main() {
    vec3 drift = vec3(sin(uTime * 0.11 + aSeed.w * 6.28) * 0.6 + uTime * 0.12, sin(uTime * 0.17 + aSeed.w * 9.0) * 0.35 + uTime * 0.03, cos(uTime * 0.13 + aSeed.w * 4.0) * 0.6) * (uBox.x / 26.0);
    vec3 p = mod(aSeed.xyz * uBox + drift - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vZ = -mv.z;
    float coc = abs(cocPx(max(vZ, 0.05)));
    float size = max(1.6 * uDpr, coc) * uSize;
    float nc = 0.3 * uBox.x / 26.0;   // near cut-off scales with the scene (metres for the pass, millimetres for the table top)
    gl_PointSize = vZ < nc ? 0.0 : min(size, 90.0);
    vec3 vd = normalize(p - cameraPosition);
    float phase = pow(max(dot(vd, uSunDir), 0.0), 3.0) * 2.5 + 0.12;
    float twinkle = 0.6 + 0.4 * sin(uTime * (0.6 + aSeed.w * 1.7) + aSeed.x * 40.0);
    vAlpha = phase * twinkle * min(1.0, pow(2.2 * uDpr / size, 1.6)) * smoothstep(nc, nc * 5.0, vZ);
    gl_Position = projectionMatrix * mv;
  }
`;
export const DUST_FRAG = /* glsl */`
  ${DEPTH}
  uniform sampler2D tDepth;
  uniform vec2 uInvRes;
  uniform vec3 uColor;
  uniform float uStrength;
  varying float vAlpha;
  varying float vZ;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;
    if (vZ > linZ(texture2D(tDepth, gl_FragCoord.xy * uInvRes).r)) discard;
    float disc = smoothstep(1.0, 0.82, r) * (0.7 + 0.3 * smoothstep(0.45, 0.92, r));
    gl_FragColor = vec4(uColor * disc * vAlpha * uStrength, 1.0);
  }
`;

/* Glow points injected into the HDR image after the paint pass (so the Kuwahara filter cannot erase them):
   they still get depth of field, bloom, halation and the film grade.
   uMode 0 = fireflies (wander + flash), 1 = lamps (flicker), 2 = stars (camera-centred, twinkle). */
export const GLOW_VERT = /* glsl */`
  ${COC}
  attribute vec4 aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uMode;
  uniform float uSize;
  uniform float uDpr;
  uniform float uAmount;
  varying float vAlpha;
  varying float vZ;
  void main() {
    vec3 p = position;
    float lum = 1.0;
    float s = aSeed.w * 6.2832;
    if (uMode < 0.5) {
      p += vec3(sin(uTime * 0.31 + s) * 1.1 + sin(uTime * 0.73 + s * 2.0) * 0.35,
                sin(uTime * 0.47 + s * 1.3) * 0.45 + 0.25 * sin(uTime * 1.3 + s),
                cos(uTime * 0.27 + s * 0.7) * 1.1 + sin(uTime * 0.61 + s * 3.0) * 0.3);
      float ph = fract(uTime * (0.11 + aSeed.x * 0.13) + aSeed.y);
      lum = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.06, 0.42, ph));   // quick flash, slow fade
      lum = max(lum, 0.03);
    } else if (uMode < 1.5) {
      lum = 0.86 + 0.14 * sin(uTime * (6.0 + aSeed.x * 5.0) + aSeed.y * 30.0) * sin(uTime * 2.3 + aSeed.z * 10.0);
    } else {
      p += cameraPosition;
      lum = 0.65 + 0.35 * sin(uTime * (1.2 + aSeed.x * 3.0) + aSeed.y * 40.0);
    }
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vZ = -mv.z;
    float core = max(1.5 * uDpr, aSize * uSize * uFocal / max(vZ, 0.05) * uPxPerMm);
    float coc = uMode > 1.5 ? 0.0 : abs(cocPx(max(vZ, 0.05)));
    float size = max(core, coc);
    gl_PointSize = vZ < 0.25 ? 0.0 : min(size * 2.2, 160.0);
    vAlpha = uAmount * lum * aSeed.z * pow(core / size, 1.6) * smoothstep(0.25, 1.2, vZ);
    gl_Position = projectionMatrix * mv;
  }
`;
export const GLOW_FRAG = /* glsl */`
  ${DEPTH}
  uniform sampler2D tDepth;
  uniform vec2 uInvRes;
  uniform float uManual;
  uniform vec3 uColor;
  uniform float uGlow;
  varying float vAlpha;
  varying float vZ;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = length(c) * 2.2;
    if (r > 2.2) discard;
    if (uManual > 0.5 && vZ > linZ(texture2D(tDepth, gl_FragCoord.xy * uInvRes).r) + 0.05) discard;
    float k = smoothstep(1.0, 0.8, r) * 0.85 + exp(-r * r * 2.5) * 0.6;   // bright core / bokeh disc + soft glow
    gl_FragColor = vec4(uColor * k * vAlpha * uGlow, 1.0);
  }
`;
