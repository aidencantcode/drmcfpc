// Device tiers. Android phones get the light mesh, fewer samples and a smaller pixel budget;
// an adaptive controller then nudges the render scale to hold the frame rate.

export const TIERS = {
  high:   { name: 'high',   model: 'assets/models/yanmen_hi.glb', pixels: 2.4e6, maxDpr: 2,   maxRadius: 6, spacing: 1.0, licSteps: 8, raySamples: 48, dofSamples: 96, dofRadScale: 0.85, bloomLevels: 6, shadowSize: 2048, anisotropy: 8, idleRefresh: 0 },
  medium: { name: 'medium', model: 'assets/models/yanmen_lo.glb', pixels: 1.1e6, maxDpr: 2,   maxRadius: 4, spacing: 1.2, licSteps: 4, raySamples: 32, dofSamples: 48, dofRadScale: 1.1,  bloomLevels: 5, shadowSize: 1536, anisotropy: 4, idleRefresh: 120 },
  low:    { name: 'low',    model: 'assets/models/yanmen_lo.glb', pixels: 0.6e6, maxDpr: 1.5, maxRadius: 3, spacing: 1.4, licSteps: 0, raySamples: 22, dofSamples: 28, dofRadScale: 1.4,  bloomLevels: 4, shadowSize: 1024, anisotropy: 2, idleRefresh: 250 },
};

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
  } else if (/Intel|SwiftShader|llvmpipe|Basic Render/i.test(gpu)) {
    tier = 'medium';
  }
  return { tier, gpu, mobile };
}

export class Adaptive {
  constructor() { this.samples = []; this.scale = 1; this.cooldown = 0; }
  // call only for frames that ran the full pipeline
  push(ms) {
    this.samples.push(ms);
    if (this.samples.length < 40) return false;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples.length = 0;
    if (this.cooldown-- > 0) return false;
    let next = this.scale;
    if (avg > 24) next = Math.max(0.5, this.scale * 0.85);
    else if (avg < 12 && this.scale < 1) next = Math.min(1, this.scale * 1.08);
    if (Math.abs(next - this.scale) > 0.01) { this.scale = next; this.cooldown = 2; return true; }
    return false;
  }
}
