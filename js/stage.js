// Everything that needs WebGL: the shared renderer, both 3D scenes, the home camera's input and the frame loop.
// js/site.js imports this only when a 3D page is opened, so the content pages never download the 3D engine.
import * as THREE from '../assets/vendor/three-0.170.0/three.module.min.js';
import { Post } from './post.js';
import { detectTier, lowerTier, TIERS, Adaptive } from './quality.js';
import { PerfMonitor, postTargets, sceneMemory } from './perf.js';
import { GALLERY } from './data.js';
import { openBox } from './pages.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

/** host: { state, cfg, params, mobile, reduced, onTime, tod(), navigate, busyLoader(on), progress(p), onLost() } */
export function createStage(host) {
  const { state, cfg, params, mobile } = host;
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.info.autoReset = false;     // count a whole frame (the post chain renders many passes), reset in the loop
  renderer.debug.checkShaderErrors = params.has('debug');      // asking for the logs makes the browser wait for every shader
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const qp = params.get('q');
  if (qp && TIERS[qp]) cfg.perf.quality = qp;
  const det = detectTier(renderer);
  const shared = {
    canvas, renderer, det, cfg,
    onTime: host.onTime,                    // the viewfinder reports every change of light
    tier: TIERS[cfg.perf.quality === 'auto' ? det.tier : cfg.perf.quality],
    adaptive: new Adaptive(),
  };
  let home = null, app = null;
  let homeLoading = null, appLoading = null;
  let dead = false;

  /** Entry-level devices (or data saver): the viewfinder is only fetched in the background, and built when it is opened. */
  const light = () => /low|min/.test(shared.tier.name) || !!navigator.connection?.saveData;
  if (light()) renderer.shadowMap.type = THREE.PCFShadowMap;
  const view = () => (state.route === 'viewfinder' ? app : home);
  /** Feed a frame time: trims the resolution first, then steps down a quality tier if that isn't enough. */
  shared.tune = (ms) => {
    if (shared.adaptive.push(ms)) { view()?.resize(); return; }
    if (!shared.adaptive.spent) return;
    const next = cfg.perf.quality === 'auto' ? lowerTier(shared.tier.name) : null;
    if (!next) { shared.adaptive.spent = false; return; }
    shared.tier = TIERS[next]; shared.det.tier = next;
    if (app) app.tier = shared.tier;
    shared.adaptive.reset(0.8);
    shared.post.setTier(shared.tier);
    view()?.resize();
  };
  shared.post = new Post(renderer, shared.tier);
  shared.resize = (share = 1) => {
    const cssW = innerWidth, cssH = innerHeight;
    let pr = Math.min(devicePixelRatio || 1, shared.tier.maxDpr);
    const budget = shared.tier.pixels * share * cfg.perf.renderScale * (cfg.perf.adaptive ? shared.adaptive.scale : 1);
    if (cssW * cssH * pr * pr > budget) pr = Math.sqrt(budget / (cssW * cssH));
    renderer.setPixelRatio(pr);
    renderer.setSize(cssW, cssH, false);
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    shared.post.setSize(v.x, v.y);
    return pr;
  };
  // the lens reflection: one finished viewfinder frame (also used to warm the viewfinder's shaders up)
  const REFLECT_W = mobile ? 960 : 1600;
  shared.scratchRT = new THREE.WebGLRenderTarget(REFLECT_W, Math.round(REFLECT_W * 9 / 16), { depthBuffer: false });
  shared.scratchRT.texture.generateMipmaps = false;

  const perf = new PerfMonitor(renderer, { mobile });
  perf.track(postTargets(shared.post));
  perf.track(() => [{ label: 'reflection', bytes: shared.scratchRT.width * shared.scratchRT.height * 4 }]);
  perf.onBudget((s, over) => {
    if (over.every((o) => o.startsWith('p95'))) return;     // speed is shared.tune's job
    // shed pixels first; memory is mostly render targets, which scale with the pixel count
    if (cfg.perf.renderScale > 0.55) {
      cfg.perf.renderScale = Math.max(0.55, cfg.perf.renderScale * 0.85);
      view()?.resize();
      if (perf.verbose) console.warn(`[perf] render scale → ${cfg.perf.renderScale.toFixed(2)} (${over.join('; ')})`);
    }
  });

  /* ───────────────────────── scenes ───────────────────────── */
  function loadHome(progress) {
    return homeLoading ||= (async () => {
      const { Home } = await import('./home.js');
      home = new Home(shared);
      // a baked sunset frame, so the lens has its reflection before (or without) the viewfinder being loaded
      const [baked] = await Promise.all([new THREE.TextureLoader().loadAsync('assets/reflect-sunset.webp').catch(() => null), home.load('assets/models/canon-at1.glb', progress)]);
      if (baked) { baked.generateMipmaps = false; baked.minFilter = THREE.LinearFilter; home.setReflection(baked, baked.image.width / baked.image.height); }
      home.onEnter = () => { if (state.route === 'home') host.navigate('viewfinder'); };
      perf.track(sceneMemory('home', () => home.scene));
      home.prints.deal(GALLERY);
      home.resize();
      home.update(0);
      try { await renderer.compileAsync(home.scene, home.camera); } catch (e) { /* compile on first draw */ }
      home.render(shared.scratchRT);   // warm the post programs up off-screen
      refreshReflection();
      return home;
    })();
  }
  function loadApp(progress) {
    return appLoading ||= (async () => {
      const { App } = await import('./viewfinder.js');
      app = new App(shared);
      window.__app = app;
      await app.load(progress);
      perf.track(sceneMemory('viewfinder', () => app.world.scene));
      refreshReflection();
      return app;
    })();
  }
  /** Get the viewfinder ready behind the home page: fully on capable devices, only its files on light ones. */
  function warmApp() {
    if (dead || navigator.connection?.saveData) return;
    if (!light() && !mobile) { loadApp().catch((e) => console.error(e)); return; }
    import('./viewfinder.js').catch(() => {});
    fetch(shared.tier.model).catch(() => {});
  }
  /** Every light but sunset shows the viewfinder's sky behind the camera, so the viewfinder must be up first. */
  async function homeSky(silent = false) {
    if (host.tod() === 'sunset' || app?.ready) return;
    if (!silent) host.busyLoader(true);
    try { await loadApp((p) => host.progress(0.5 + p * 0.5)); } catch (e) { console.error(e); }
    if (!silent) host.busyLoader(false);
  }
  function refreshReflection() {
    if (!home || !app?.ready) return;
    app.snapshot(shared.scratchRT);
    home.setWorld(app.world, app.cfg.time);    // noon and night open the home onto the viewfinder's sea and sky
    document.body.dataset.homeMode = home.mode;
    home.setReflection(shared.scratchRT.texture, shared.scratchRT.width / shared.scratchRT.height);
  }

  /* ───────────────────────── home input ───────────────────────── */
  let touchedAt = performance.now();
  const touched = () => { touchedAt = performance.now(); };
  addEventListener('pointerdown', touched, { passive: true });
  addEventListener('pointermove', touched, { passive: true });
  addEventListener('keydown', touched);

  function bindHomeInput() {
    const ptrs = new Map();
    let pinch0 = 0, z0 = 0, downAt = 0, moved = 0, downX = 0, downY = 0, swipe = false;
    const live = () => state.route === 'home' && home?.ready && home.active;
    canvas.addEventListener('pointermove', (e) => {
      if (!live()) return;
      const p = ptrs.get(e.pointerId);
      let dy = 0;
      if (p) { dy = e.clientY - p.y; moved += Math.abs(e.clientX - p.x) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY; }
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        home.zoomTo(z0 + Math.log(d / Math.max(20, pinch0)) * 0.85);
        return;
      }
      // one finger up the screen is the phone's scroll wheel: it pulls focus into the lens
      if (p && e.pointerType !== 'mouse') {
        if (!swipe && Math.abs(e.clientY - downY) > 14 && Math.abs(e.clientY - downY) > Math.abs(e.clientX - downX)) swipe = true;
        if (swipe) { home.prints.hover = -1; home.zoomBy(-dy * 2.4 / innerHeight); }
      }
      if (e.pointerType === 'mouse' || ptrs.size === 1) home.setParallax(e.clientX / innerWidth * 2 - 1, swipe ? 0 : e.clientY / innerHeight * 2 - 1);
      const over = e.pointerType === 'mouse' && home.hitLens(e.clientX, e.clientY);
      if (e.pointerType === 'mouse') home.prints.hover = over ? -1 : home.hitPrint(e.clientX, e.clientY);
      canvas.style.cursor = over ? 'zoom-in' : home.prints.hover >= 0 ? 'pointer' : 'default';
      $('lensTarget').classList.toggle('hover', over);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!live()) return;
      canvas.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      downAt = performance.now(); moved = 0; downX = e.clientX; downY = e.clientY; swipe = false;
      if (e.pointerType !== 'mouse' && ptrs.size === 1) home.prints.hover = home.hitLens(e.clientX, e.clientY) ? -1 : home.hitPrint(e.clientX, e.clientY);   // a finger picks it up too
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); z0 = home.z.target; }
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (!live() || ptrs.size) return;
      const tap = e.type === 'pointerup' && moved < 10 && performance.now() - downAt < 450;
      if (tap && home.hitLens(e.clientX, e.clientY)) home.trigger();
      else if (tap && home.hitPrint(e.clientX, e.clientY) >= 0) openPrint(home.prints.hover = home.hitPrint(e.clientX, e.clientY), e.pointerType === 'mouse' ? 0 : 320);
      else if (e.pointerType !== 'mouse') home.prints.hover = -1;
    };
    // let a finger-tapped print rise into view before the photo opens
    const openPrint = async (i, delay) => {
      if (delay) await wait(delay);
      if (state.route === 'home' && !state.busy) openBox(home.prints.shown, i, true);
      if (delay) home.prints.hover = -1;
    };
    canvas.addEventListener('pointerleave', () => { if (home?.prints && !ptrs.size) home.prints.hover = -1; });
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => {
      if (!live()) return;
      e.preventDefault();
      touched();
      // scroll forward (or pinch on a trackpad) moves into the lens
      const d = e.ctrlKey ? -e.deltaY * 0.01 : e.deltaY * 0.0011;
      home.zoomBy(d);
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!live() || e.target.closest?.('input,textarea,a,button') || $('lbox').classList.contains('show') || document.body.classList.contains('menu-open')) return;
      if (e.key === 'Enter') home.trigger();
      else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') home.zoomBy(0.12);
      else if (e.key === 'ArrowDown' || e.key === '-') home.zoomBy(-0.12);
    });
  }

  /* ───────────────────────── frame loop ───────────────────────── */
  // Full speed only while something moves; at rest 30 fps carries the grain, dust and sea at a fraction of the power,
  // and a phone that hasn't been touched for a while drops lower still. Nothing renders behind the open menu or a photo.
  let last = performance.now(), drew = false, coveredAt = 0;
  const cache = {};
  const once = (k, v, fn) => { if (cache[k] !== v) { cache[k] = v; fn(v); } };      // touch the DOM only when a value changes
  function covered(t) {
    if (!document.body.classList.contains('menu-open') && !$('lbox').classList.contains('show')) { coveredAt = 0; return false; }
    coveredAt ||= t;
    return t - coveredAt > 950;
  }
  function restMs(t) {
    if (mobile && t - touchedAt > 9000) return 62;
    return shared.tier.name === 'min' ? 40 : 29;
  }
  const homeEl = $('home'), lensEl = $('lensTarget'), zoomEl = $('homeZoom'), focusEl = $('homeFocus'), tagEl = $('printTag'), tagText = tagEl.querySelector('span');
  /** Called by the site on every animation frame while a 3D page is up. raf: ms since the previous one. */
  function tick(t, raf) {
    if (dead) return;
    const r = state.route;
    perf.route = r;
    // the gap after a drawn frame shows its real cost, whatever rate we choose to draw at
    if (drew) {
      perf.frame(raf);
      if (r === 'home' && home?.active && cfg.perf.adaptive && !state.busy) shared.tune(raf);
    }
    drew = false;
    if (covered(t)) { last = t; return; }
    const scene = r === 'home' ? home : app;
    if (!scene?.ready || !scene.active) { last = t; return; }
    if (!state.busy && !scene.lively && t - last < restMs(t)) return;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    drew = true;
    const t0 = performance.now();
    renderer.info.reset();
    if (r === 'home') {
      const z = home.update(dt);
      home.render(null);
      // the camera hints: brackets that track the lens, and a focus scale on the side
      const s = home.screenOfLens();
      const size = Math.round(Math.max(54, s.r * 2.6));
      lensEl.style.transform = `translate(${s.x - size / 2}px, ${s.y - size / 2}px)`;
      once('size', size, () => { lensEl.style.width = lensEl.style.height = `${size}px`; });
      once('focus', home.focusM < 1 ? `${(home.focusM * 100).toFixed(0)} cm` : `${home.focusM.toFixed(2)} m`, (v) => { focusEl.textContent = v; });
      once('z', Math.min(1, z).toFixed(3), (v) => {
        lensEl.style.opacity = String(Math.max(0, 1 - z * 1.4));
        zoomEl.style.setProperty('--z', v);
        homeEl.style.setProperty('--homeZ', v);
      });
      const tag = home.prints.labelAt(home.camera);
      tagEl.classList.toggle('on', !!tag);
      if (tag) {
        // keep the label inside the screen, however close to the edge the print lies
        const half = tagEl.offsetWidth / 2 + 8;
        tagEl.style.transform = `translate(${Math.max(half, Math.min(innerWidth - half, tag.x))}px, ${tag.y}px)`;
        const label = home.prints.photos[home.prints.hover]?.title || 'Open photo';
        if (tagText.textContent !== label) tagText.textContent = label;
      }
    } else app.frame(dt);
    perf.cpuMs = performance.now() - t0;
  }

  /* ───────────────────────── upkeep ───────────────────────── */
  let sizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(sizeTimer);
    sizeTimer = setTimeout(() => { if (state.route === 'home') home?.resize(); else if (state.route === 'viewfinder') app?.resize(); }, mobile ? 120 : 0);
  });
  document.addEventListener('visibilitychange', () => { last = performance.now(); drew = false; });
  // phones take the GPU back from pages left in the background
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; host.onLost(); });
  canvas.addEventListener('webglcontextrestored', () => host.onRestored());

  bindHomeInput();
  shared.resize();
  return {
    shared, perf, light, loadHome, loadApp, warmApp, homeSky, refreshReflection, tick,
    deal: () => home?.prints.deal(GALLERY),
    get home() { return home; }, get app() { return app; }, get dead() { return dead; },
  };
}
