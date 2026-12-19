// Every tunable value lives here. The debug panel (press D, or add ?debug to the URL)
// edits this object live and can copy it as JSON. Paste that JSON back here to bake it in.

export const DEFAULTS = {
  time: 'sunset',         // sunrise | noon | sunset (see TIMES below)

  lens: {
    focal: 50,            // mm (the Blender camera is a 50mm)
    aperture: 2.8,        // f-number
    focus: 24,            // metres, set by tap-to-focus
    iso: 200,
    ev: 0,                // exposure compensation (stops)
    format: '35mm',       // 35mm | 645 | 6x7: bigger negative = shallower depth of field + finer grain
  },

  view: {
    yawLimit: 26,         // degrees the orbit can swing left/right
    pitchUp: 9, pitchDown: 7,
    dragSpeed: 1.0,
    handheld: 0.0,        // 0 = tripod, 1 = handheld breathing sway
  },

  sun: {
    // light that shades the terrain (degrees, azimuth relative to the camera's start heading, + = right)
    lightAz: 38, lightEl: 13,
    intensity: 4.2,
    color: '#ffb066',
    // visible sun in the sky: drives the disc, god rays and the fog glow
    discAz: 7, discEl: -3.5,
    discSize: 0.6,        // degrees
    discIntensity: 30,
  },

  sky: {
    zenith: '#121a1c',
    horizon: '#3b3d33',
    glow: '#ff8a2a',
    haze: '#3f3d33',
    horizonDip: -7,       // degrees: where the sky's horizon sits (the camera looks down, the ridge is below true horizontal)
    span: 16,             // degrees of sky the gradient spans above that horizon
    glowIntensity: 0.75,
    glowFalloff: 4.5,
    exposure: 0.8,
  },

  clouds: {
    procedural: true,
    cover: 0.52, softness: 0.22, scale: 1.6, speed: 0.012,
    opacity: 0.9, lit: 1.1, shade: '#1c2120', rim: 2.0,
    // PNG cloud cards: drop files into assets/clouds/ and list them in assets/clouds/clouds.json,
    // or drag & drop PNGs onto the page while the debug panel is open.
    cardOpacity: 1.0, cardBrightness: 1.0, cardRim: 1.6, cardHaze: 0.45,
  },

  sea: {
    enabled: true,
    level: -0.2,          // degrees: sea horizon relative to the sky's dipped horizon
    color: '#1d2a26',     // deep water body colour (seen looking down, where fresnel is low)
    scale: 1.0,           // wave size (bigger = smaller waves)
    waves: 0.35,          // wave steepness: spreads the sun's reflection into a glitter path
    speed: 0.9,
    glint: 45,            // sun glint brightness (HDR: feeds bloom, halation and god rays)
    sharpness: 900,       // tightness of the glint highlight
    sparkle: 1.0,         // twinkling sparkles along the glitter path
    haze: 0.007,          // distance fog over the water
    fogBank: 0.55,        // distant fog bank on the horizon; gaps let shafts of sun through
    bankHeight: 1.6,      // degrees
    bankColor: '#6b5a44',
  },

  night: {
    moon: 0,              // 0 = the disc is the sun, 1 = a full moon (maria, craters, halo)
    stars: 0,
    fireflies: 0,
    lamps: 0,             // house lights / lanterns: glow points + warm light on nearby walls
    fireflyCount: 240,
    fireflySize: 1.0,
    fireflyColor: '#c6ff6a',
    fireflyGlow: 7,
    lampColor: '#ffa24a',
    lampGlow: 7,
    lampLight: 0.45,      // how strongly the lamps light the terrain
    lampRange: 2.2,       // metres
    villageGlow: 6,       // the scattered distant lights on the far hills
    starGlow: 10,
  },

  lapse: {
    hold: 2.5,            // seconds each time of day is held
    blend: 5.0,           // seconds to blend into the next
    skySpeed: 10,         // cloud / fog-bank speed-up while the time-lapse runs
  },

  light: {
    sky: '#5d7a7c',       // ambient from above (teal)
    ground: '#4a3626',    // bounce from below (umber)
    ambient: 0.55,
    wrap: 0.35,
    albedo: 1.0,
    albedoSaturation: 0.9,
    shadowSoftness: 1.6,
    shadowStrength: 0.85,
  },

  fog: {
    color: '#45463c',
    sunColor: '#ffa64d',
    density: 0.011,
    heightFalloff: 0.16,
    base: -12,            // world height where the fog is thickest
    sunScatter: 0.75,
    anisotropy: 0.76,
  },

  paint: {
    enabled: true,
    radius: 5,            // Kuwahara kernel radius (px); quality tier may cap it
    spacing: 1.0,         // sample spacing: >1 = bigger strokes for the same cost
    sharpness: 9,         // q
    hardness: 9,
    anisotropy: 1.0,      // alpha: how much strokes stretch along edges
    zeroCrossing: 0.58,
    zeta: 0,              // 0 = auto (1 / radius)
    tensorBlur: 3.0,
    smear: 0.55,          // flow-aligned brush smear (line integral convolution)
    strokeLength: 5,      // px per LIC step
    relief: 0.35,         // impasto lighting from stroke texture
    bristle: 0.35,
    canvas: 0.05,         // canvas weave
    strength: 1.0,        // mix painted vs. photographic
  },

  rays: {
    enabled: true,
    strength: 0.45,
    density: 0.92,
    decay: 0.955,
    threshold: 1.4,
    radius: 0.4,         // how far from the sun the source mask reaches
    color: '#ffc38a',
  },

  dof: {
    enabled: true,
    maxBlur: 26,          // max circle of confusion (px)
    sharpBias: 0.6,
    boost: 1.0,           // 1 = physically based; >1 exaggerates
  },

  bloom: {
    strength: 0.06,       // wide soft glow built from the same highlight pyramid as halation
    radius: 0.85,
  },

  halation: {
    strength: 0.6,
    threshold: 1.1,
    radius: 0.7,
    color: '#ff4a12',     // red layer scatter → orange-red halo
    edge: 1.0,           // how much the halo hugs edges (vs. a plain glow)
  },

  film: {
    stock: 'golden',
    exposure: 0.8,
    temperature: 0.12,    // −1 cool … +1 warm
    todShift: 0,          // white-balance shift set by the time of day (added to the stock's temperature)
    todSplit: 1,          // time-of-day multiplier on the stock's split toning (noon keeps highlights neutral)
    tint: 0.02,
    contrast: 1.0,
    saturation: 1.0,
    crosstalk: 0.25,      // dye-layer interaction: richer, film-like colour separation
    toe: 0.12,
    shoulder: 0.9,
    blackLift: 0.03,
    shadowTint: '#1c3330',
    highlightTint: '#ffb35c',
    split: 0.35,
    fade: 0.0,
    bw: false,
  },

  lensfx: {
    grain: 0.38,
    grainSize: 1.0,
    grainColor: 0.35,     // 0 = mono grain, 1 = independent per channel
    grainFps: 24,
    vignette: 0.45,
    optical: 1.0,         // physically motivated cos⁴ + wide-aperture vignetting
    aberration: 0.35,
    weave: 0.25,          // gate weave
    flicker: 0.012,
  },

  dust: {
    enabled: true,
    count: 220,
    strength: 0.75,
    size: 1.0,
  },

  perf: {
    quality: 'auto',      // auto | high | medium | low
    renderScale: 1.0,     // multiplier on the quality tier's pixel budget
    adaptive: true,
    idleRefresh: 0,       // ms between full re-renders when nothing moves (0 = every frame)
    view: 'final',        // debug view: final | scene | paint | tensor | coc | rays | bloom
  },
};

// Film stocks: each one overrides parts of `film`, `halation`, `lensfx`.
export const STOCKS = {
  golden: {
    label: 'GOLDEN 200', iso: 200,
    film: { temperature: 0.16, tint: 0.02, contrast: 1.02, saturation: 1.05, crosstalk: 0.25, toe: 0.12, shoulder: 0.9, blackLift: 0.03,
            shadowTint: '#1c3330', highlightTint: '#ffb35c', split: 0.35, fade: 0.0, bw: false },
    halation: { strength: 0.42, color: '#ff4a12' },
    lensfx: { grain: 0.38, grainColor: 0.35 },
  },
  cine: {
    label: 'CINE 500T', iso: 500,
    film: { temperature: 0.04, tint: -0.03, contrast: 1.12, saturation: 0.95, crosstalk: 0.32, toe: 0.18, shoulder: 0.85, blackLift: 0.02,
            shadowTint: '#0f2a2c', highlightTint: '#ff9a3a', split: 0.55, fade: 0.0, bw: false },
    halation: { strength: 0.8, color: '#ff2a08' },
    lensfx: { grain: 0.5, grainColor: 0.45 },
  },
  verde: {
    label: 'VERDE 400', iso: 400,
    film: { temperature: -0.06, tint: -0.08, contrast: 0.92, saturation: 0.78, crosstalk: 0.18, toe: 0.2, shoulder: 0.92, blackLift: 0.06,
            shadowTint: '#1f3a32', highlightTint: '#d9c9a0', split: 0.45, fade: 0.08, bw: false },
    halation: { strength: 0.3, color: '#ff5a2a' },
    lensfx: { grain: 0.45, grainColor: 0.3 },
  },
  ember: {
    label: 'EMBER 800', iso: 800,
    film: { temperature: 0.38, tint: 0.04, contrast: 1.18, saturation: 1.12, crosstalk: 0.35, toe: 0.22, shoulder: 0.82, blackLift: 0.015,
            shadowTint: '#2a1408', highlightTint: '#ffa020', split: 0.5, fade: 0.0, bw: false },
    halation: { strength: 0.65, color: '#ff3a00' },
    lensfx: { grain: 0.6, grainColor: 0.5 },
  },
  silver: {
    label: 'SILVER 400', iso: 400,
    film: { temperature: 0, tint: 0, contrast: 1.2, saturation: 0, crosstalk: 0, toe: 0.2, shoulder: 0.88, blackLift: 0.025,
            shadowTint: '#202020', highlightTint: '#f0e6d6', split: 0.12, fade: 0.0, bw: true },
    halation: { strength: 0.22, color: '#ffffff' },
    lensfx: { grain: 0.62, grainColor: 0.0 },
  },
};

// Time of day: each preset overrides the light, sky, clouds and fog. Switching eases between them.
export const TIMES = {
  sunrise: {
    label: 'SUNRISE', ev100: 12.8,
    sun: { lightAz: -42, lightEl: 9, intensity: 3.4, color: '#ffc49a', discAz: -2, discEl: -6.6, discSize: 0.6, discIntensity: 26 },
    sky: { zenith: '#3f6f8c', horizon: '#c9dde4', glow: '#ffb08a', haze: '#8ea2aa', glowIntensity: 0.55, glowFalloff: 4.0, exposure: 0.9, span: 16 },
    clouds: { cover: 0.46, scale: 1.6, lit: 1.6, shade: '#6b7c8a', rim: 1.6, opacity: 0.85 },
    fog: { color: '#8a9ea8', sunColor: '#ffc09a', density: 0.017, sunScatter: 0.6 },
    light: { sky: '#8fb2c6', ground: '#5a4a42', ambient: 0.7 },
    film: { exposure: 0.8, todShift: -0.1, todSplit: 0.8 },
    night: { moon: 0, stars: 0, fireflies: 0, lamps: 0.15 },
    sea: { color: '#22343c', glint: 60, waves: 0.4, haze: 0.008, fogBank: 0.8, bankHeight: 2.2, bankColor: '#c8a894' },
  },
  noon: {
    label: 'HIGH NOON', ev100: 15,
    sun: { lightAz: 18, lightEl: 64, intensity: 5.2, color: '#fff3e2', discAz: 12, discEl: 55, discSize: 0.6, discIntensity: 30 },
    sky: { zenith: '#4aa6ea', horizon: '#d2f1fc', glow: '#eaf6ff', haze: '#a6cde0', glowIntensity: 0.2, glowFalloff: 3.0, exposure: 1.25, span: 16 },
    clouds: { cover: 0.55, lit: 3.6, shade: '#8ea3b8', rim: 0.5, opacity: 1.0, scale: 1.2 },
    fog: { color: '#9fc0d2', sunColor: '#fff4e4', density: 0.007, sunScatter: 0.2 },
    light: { sky: '#9cc8e6', ground: '#6b5a48', ambient: 0.78 },
    film: { exposure: 0.6, todShift: -0.46, todSplit: 0.25 },
    night: { moon: 0, stars: 0, fireflies: 0, lamps: 0 },
    sea: { color: '#1b4f6a', glint: 30, waves: 0.3, haze: 0.008, fogBank: 0.25, bankHeight: 1.2, bankColor: '#d8e8f0' },
  },
  sunset: {
    label: 'SUNSET', ev100: 12.3,
    sun: { lightAz: 38, lightEl: 13, intensity: 4.2, color: '#ffb066', discAz: 7, discEl: -3.5, discSize: 0.6, discIntensity: 30 },
    sky: { zenith: '#121a1c', horizon: '#3b3d33', glow: '#ff8a2a', haze: '#3f3d33', glowIntensity: 0.75, glowFalloff: 4.5, exposure: 0.8, span: 16 },
    clouds: { cover: 0.52, scale: 1.6, lit: 1.1, shade: '#1c2120', rim: 2.0, opacity: 0.9 },
    fog: { color: '#45463c', sunColor: '#ffa64d', density: 0.011, sunScatter: 0.75 },
    light: { sky: '#5d7a7c', ground: '#4a3626', ambient: 0.55 },
    film: { exposure: 0.8, todShift: 0, todSplit: 1 },
    sea: { color: '#1d2a26', glint: 45, waves: 0.35, haze: 0.007, fogBank: 0.55, bankHeight: 1.6, bankColor: '#6b5a44' },
    night: { moon: 0, stars: 0, fireflies: 0.15, lamps: 0.45 },
  },
  night: {
    label: 'FULL MOON', ev100: -1,
    sun: { lightAz: -30, lightEl: 28, intensity: 0.75, color: '#b4c8ee', discAz: 3, discEl: -4.4, discSize: 1.0, discIntensity: 6 },
    sky: { zenith: '#02050c', horizon: '#111c30', glow: '#3a5280', haze: '#121c2e', glowIntensity: 0.3, glowFalloff: 4.0, exposure: 0.8, span: 16 },
    clouds: { cover: 0.4, scale: 1.6, lit: 0.9, shade: '#070c16', rim: 2.4, opacity: 0.8 },
    fog: { color: '#121c2c', sunColor: '#7f9cd0', density: 0.012, sunScatter: 0.55 },
    light: { sky: '#22365a', ground: '#0e0d0b', ambient: 0.3 },
    film: { exposure: 0.95, todShift: -0.36, todSplit: 0.3 },
    sea: { color: '#060b14', glint: 22, waves: 0.4, haze: 0.009, fogBank: 0.45, bankHeight: 1.4, bankColor: '#1d2a42' },
    night: { moon: 1, stars: 1, fireflies: 1, lamps: 1 },
  },
};

export const FORMATS = {
  '35mm': { gauge: 36, label: '35mm', grain: 1.0 },
  '645':  { gauge: 56, label: '645',  grain: 0.7 },
  '6x7':  { gauge: 70, label: '6×7',  grain: 0.55 },
};

const STORE_KEY = 'fpc-settings-v1';

export function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

export function deepMerge(target, src) {
  for (const k in src) {
    if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && target[k] && typeof target[k] === 'object') deepMerge(target[k], src[k]);
    else target[k] = src[k];
  }
  return target;
}

export function loadSettings() {
  const s = deepClone(DEFAULTS);
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) deepMerge(s, JSON.parse(saved));
  } catch (e) { /* ignore */ }
  return s;
}
export function saveSettings(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {} }
export function clearSettings() { try { localStorage.removeItem(STORE_KEY); } catch (e) {} }
