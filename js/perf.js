// Performance + memory watchdog.
// Logs a compact report every 5 s (console, and the ?perf HUD), estimates GPU memory from the render targets
// and textures we own, reads Chrome's JS heap, and lowers the render scale before memory runs away.

const MB = 1024 * 1024;
export const BUDGET = {
  heapMB: 220,          // JS heap
  gpuMB: 360,           // estimated GPU memory (render targets + textures + geometry)
  mobileGpuMB: 220,
  frameMs: 34,          // p95 frame time before we shed pixels
};

function bytesForTexture(t) {
  const img = t.image;
  const w = img?.width || img?.videoWidth || 0, h = img?.height || img?.videoHeight || 0;
  if (!w || !h) return 0;
  const bpp = t.type === 1016 /* HalfFloat */ ? 8 : t.type === 1015 /* Float */ ? 16 : 4;
  return w * h * bpp * (t.generateMipmaps && t.minFilter >= 1007 ? 1.34 : 1);
}

export class PerfMonitor {
  constructor(renderer, { mobile = false } = {}) {
    this.r = renderer;
    this.mobile = mobile;
    this.frames = [];
    this.last = performance.now();
    this.lastReport = this.last;
    this.sources = [];          // () => [{ label, bytes }]
    this.listeners = [];
    this.hud = null;
    this.history = [];
    this.verbose = /[?&](perf|debug)\b/.test(location.search);
    if (/[?&]perf\b/.test(location.search)) this.showHud();
    window.__perf = this;
  }

  /** Something that owns GPU memory reports what it holds. */
  track(fn) { this.sources.push(fn); }
  onBudget(fn) { this.listeners.push(fn); }

  frame(ms) {
    this.frames.push(ms);
    if (this.frames.length > 240) this.frames.shift();
    const now = performance.now();
    if (now - this.lastReport > 5000) { this.lastReport = now; this.report(); }
  }

  gpuEstimate() {
    let bytes = 0;
    const parts = [];
    for (const f of this.sources) for (const p of f()) { bytes += p.bytes; parts.push(p); }
    return { bytes, parts };
  }

  snapshot(route = this.route || '') {
    const sorted = [...this.frames].sort((a, b) => a - b);
    const q = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
    const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
    const info = this.r.info;
    const mem = performance.memory;
    const gpu = this.gpuEstimate();
    return {
      t: Math.round(performance.now() / 1000), route,
      fps: avg ? +(1000 / avg).toFixed(1) : 0, p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1),
      calls: info.render.calls, tris: info.render.triangles, programs: info.programs?.length ?? 0,
      geometries: info.memory.geometries, textures: info.memory.textures,
      gpuMB: +(gpu.bytes / MB).toFixed(1),
      heapMB: mem ? +(mem.usedJSHeapSize / MB).toFixed(1) : null,
      heapLimitMB: mem ? Math.round(mem.jsHeapSizeLimit / MB) : null,
      parts: gpu.parts.map((p) => `${p.label} ${(p.bytes / MB).toFixed(1)}`).join(', '),
    };
  }

  report() {
    const s = this.snapshot(this.route);
    this.history.push(s);
    if (this.history.length > 120) this.history.shift();
    const gpuBudget = this.mobile ? BUDGET.mobileGpuMB : BUDGET.gpuMB;
    const over = [];
    if (s.heapMB != null && s.heapMB > BUDGET.heapMB) over.push(`heap ${s.heapMB} MB > ${BUDGET.heapMB}`);
    if (s.gpuMB > gpuBudget) over.push(`gpu ~${s.gpuMB} MB > ${gpuBudget}`);
    if (s.p95 > BUDGET.frameMs && this.route !== 'page') over.push(`p95 ${s.p95} ms > ${BUDGET.frameMs}`);
    const line = `[perf] ${s.route} ${s.fps} fps · p50 ${s.p50} / p95 ${s.p95} ms · ${s.calls} calls ${(s.tris / 1000).toFixed(0)}k tris · ${s.programs} programs ${s.textures} tex ${s.geometries} geo · GPU ~${s.gpuMB} MB · heap ${s.heapMB ?? '?'} MB`;
    if (over.length) { if (this.verbose) console.warn(line, '· OVER BUDGET:', over.join('; ')); for (const f of this.listeners) f(s, over); }
    else if (this.verbose) console.info(line);
    if (this.hud) this.hud.textContent = `${line.replace('[perf] ', '')}\n${s.parts}`;
    return s;
  }

  showHud() {
    this.hud = document.createElement('div');
    this.hud.className = 'perf-hud';
    document.body.appendChild(this.hud);
  }
}

/** GPU bytes held by the post chain's render targets. */
export function postTargets(post) {
  return () => {
    let b = 0;
    for (const t of post.targets) b += t.width * t.height * (t.texture.type === 1016 ? 8 : 4);
    if (post.depthTex) b += post.w * post.h * 4;
    return [{ label: 'post RTs', bytes: b }];
  };
}
/** GPU bytes for every texture / geometry reachable from a scene. */
export function sceneMemory(label, getScene) {
  const seenT = new WeakSet(), seenG = new WeakSet();
  let cache = null, at = 0;
  return () => {
    const now = performance.now();
    if (cache && now - at < 10000) return cache;
    const scene = getScene();
    if (!scene) return [];
    let tb = 0, gb = 0;
    const tset = new Set(), gset = new Set();
    scene.traverse((o) => {
      if (o.geometry && !gset.has(o.geometry)) {
        gset.add(o.geometry);
        for (const k in o.geometry.attributes) gb += o.geometry.attributes[k].array.byteLength;
        if (o.geometry.index) gb += o.geometry.index.array.byteLength;
      }
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) for (const k in m) {
        const v = m[k];
        if (v && v.isTexture && !tset.has(v)) { tset.add(v); tb += bytesForTexture(v); }
      }
      if (o.material?.uniforms) for (const k in o.material.uniforms) {
        const v = o.material.uniforms[k].value;
        if (v && v.isTexture && !v.isRenderTargetTexture && !tset.has(v)) { tset.add(v); tb += bytesForTexture(v); }
      }
    });
    if (scene.environment && !tset.has(scene.environment)) tb += 256 * 256 * 8 * 6 * 1.4;
    void seenT; void seenG;
    cache = [{ label: `${label} tex`, bytes: tb }, { label: `${label} geo`, bytes: gb }];
    at = now;
    return cache;
  };
}
