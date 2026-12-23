// Device tiers. Android phones get the light mesh, fewer samples and a smaller pixel budget;
// an adaptive controller then nudges the render scale to hold the frame rate.

// viewScale: the viewfinder's share of the pixel budget. Its brush filter is the costliest pass and hides the difference.
export const TIERS = {
  high:   { name: 'high',   model: 'assets/models/yanmen_hi.glb', pixels: 2.2e6, viewScale: 0.68, maxDpr: 2,   maxRadius: 6, spacing: 1.0, licSteps: 8, raySamples: 48, dofSamples: 72, dofRadScale: 1.0, bloomLevels: 6, shadowSize: 2048, anisotropy: 8, idleRefresh: 0 },
  medium: { name: 'medium', model: 'assets/models/yanmen_lo.glb', pixels: 1.1e6, viewScale: 0.8, maxDpr: 2,   maxRadius: 4, spacing: 1.2, licSteps: 4, raySamples: 32, dofSamples: 48, dofRadScale: 1.1,  bloomLevels: 5, shadowSize: 1024, anisotropy: 4, idleRefresh: 120 },
  low:    { name: 'low',    model: 'assets/models/yanmen_lo.glb', pixels: 0.6e6, viewScale: 0.9, maxDpr: 1.5, maxRadius: 3, spacing: 1.4, licSteps: 0, raySamples: 22, dofSamples: 28, dofRadScale: 1.4,  bloomLevels: 4, shadowSize: 1024, anisotropy: 2, idleRefresh: 250 },
  // entry-level Android: everything still there, at the lowest sample counts that hold together
  min:    { name: 'min',    model: 'assets/models/yanmen_lo.glb', pixels: 0.38e6, viewScale: 0.9, maxDpr: 1.25, maxRadius: 2, spacing: 1.6, licSteps: 0, raySamples: 14, dofSamples: 16, dofRadScale: 1.9, bloomLevels: 4, shadowSize: 768, anisotropy: 1, idleRefresh: 250 },
};
const ORDER = ['high', 'medium', 'low', 'min'];
const TIER_KEY = 'fpc-tier', WEEK = 6048e5;
/** What this device settled on last time (forgotten after a week, in case it was just a busy moment). */
function learned() {
  try { const s = JSON.parse(localStorage.getItem(TIER_KEY)); if (s && TIERS[s.t] && Date.now() - s.at < WEEK) return s.t; } catch (e) { /* none */ }
  return null;
}
export function lowerTier(name) {
  const next = ORDER[ORDER.indexOf(name) + 1];
  if (next) try { localStorage.setItem(TIER_KEY, JSON.stringify({ t: next, at: Date.now() })); } catch (e) { /* private mode */ }
  return next || null;
}

export function detectTier(renderer) {
  const ua = navigator.userAgent;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch (e) {}
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  let tier = 'high';
  if (mobile) {
    tier = 'medium';
    // older / budget GPUs
    if (/Mali-(G5|G3|T)|Adreno \(TM\) [3-5]\d\d|Adreno \(TM\) 6[0-1]\d|PowerVR/i.test(gpu) || mem <= 3 || cores <= 4) tier = 'low';
    if (/Mali-(T|G3|G5[12]\b)|Adreno \(TM\) [3-5]\d\d|PowerVR Rogue G/i.test(gpu) || mem <= 2) tier = 'min';
  } else if (/Intel|SwiftShader|llvmpipe|Basic Render/i.test(gpu)) {
    tier = 'medium';
  }
  const l = learned();
  if (l && ORDER.indexOf(l) > ORDER.indexOf(tier)) tier = l;
  return { tier, gpu, mobile };
}

export class Adaptive {
  constructor() { this.samples = []; this.sum = 0; this.scale = 1; this.cooldown = 0; this.spent = false; }
  reset(scale = 1) { this.samples.length = 0; this.sum = 0; this.scale = scale; this.cooldown = 1; this.spent = false; }
  /** Frame times in; true when the render scale changed. A slow phone is judged within about half a second.
   *  `spent` is set when the lowest scale still isn't fast enough: time for a lighter tier. */
  push(ms) {
    this.samples.push(ms); this.sum += ms;
    if (this.samples.length < 40 && !(this.samples.length >= 12 && this.sum > 500)) return false;
    const mid = this.samples.sort((a, b) => a - b)[this.samples.length >> 1];     // median: loading hitches don't count
    this.samples.length = 0; this.sum = 0;
    if (this.cooldown-- > 0) return false;
    let next = this.scale;
    if (mid > 55) next = this.scale * 0.65;
    else if (mid > 24) next = this.scale * 0.85;
    else if (mid < 12 && this.scale < 1) next = Math.min(1, this.scale * 1.08);
    next = Math.max(0.5, next);
    if (mid > 24 && this.scale <= 0.51) { this.spent = true; return false; }
    if (Math.abs(next - this.scale) > 0.01) { this.scale = next; this.cooldown = 1; return true; }
    return false;
  }
}
