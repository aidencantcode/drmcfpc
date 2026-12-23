// Site shell: one WebGL context shared by the home camera and the viewfinder, a hash router with
// shutter (iris) transitions, the fun-fact loader, the menu, and the content pages built from data.js.
import * as THREE from 'three';
import { loadSettings, TIMES } from './config.js';
import { Post } from './post.js';
import { detectTier, TIERS, Adaptive } from './quality.js';
import { Iris } from './ui.js';
import { shutterSound } from './capture.js';
import { PerfMonitor, postTargets, sceneMemory } from './perf.js';
import { CLUB, FACTS, FESTS, PANEL, GALLERY } from './data.js';
import { renderPage, bindPageUI, openBox, closeBox } from './pages.js';

const $ = (id) => document.getElementById(id);
const q = (s, r = document) => r.querySelector(s);
const qa = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const PARAMS = new URLSearchParams(location.search);
const MOBILE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const ROUTES = { '': 'home', home: 'home', viewfinder: 'viewfinder', achievements: 'about', gallery: 'gallery', panel: 'panel', about: 'about', contact: 'contact' };   // achievements: old links land on the fests
const IS3D = (r) => r === 'home' || r === 'viewfinder';
const TITLES = { home: '', viewfinder: 'Viewfinder', gallery: 'Gallery', panel: 'Executive Panel', about: 'About', contact: 'Contact', 404: 'Out of focus' };

/* ───────────────────────── time of day: one palette for the whole site ───────────────────────── */
const TOD_KEY = 'fpc-tod';
let tod = 'sunset';
function setTod(k, save = true) {
  if (!TIMES[k]) return;
  tod = k;
  document.documentElement.dataset.tod = k;       // css/site.css holds the palettes
  q('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (save) try { localStorage.setItem(TOD_KEY, k); } catch (e) { /* private mode */ }
}

/* ───────────────────────── shared WebGL ───────────────────────── */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.info.autoReset = false;     // count a whole frame (the post chain renders many passes), reset in the loop
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cfg = loadSettings();
let storedTod = null;
try { storedTod = localStorage.getItem(TOD_KEY); } catch (e) { /* private mode */ }
cfg.time = [PARAMS.get('time'), storedTod, cfg.time].find((k) => TIMES[k]) || 'sunset';
setTod(cfg.time, false);
const qp = PARAMS.get('q');
if (qp && TIERS[qp]) cfg.perf.quality = qp;
const det = detectTier(renderer);
const shared = {
  canvas, renderer, det, cfg,
  onTime: setTod,                    // the viewfinder reports every change of light
  tier: TIERS[cfg.perf.quality === 'auto' ? det.tier : cfg.perf.quality],
  adaptive: new Adaptive(),
};
shared.post = new Post(renderer, shared.tier);
shared.resize = () => {
  const cssW = innerWidth, cssH = innerHeight;
  let pr = Math.min(devicePixelRatio || 1, shared.tier.maxDpr);
  const budget = shared.tier.pixels * cfg.perf.renderScale * (cfg.perf.adaptive ? shared.adaptive.scale : 1);
  if (cssW * cssH * pr * pr > budget) pr = Math.sqrt(budget / (cssW * cssH));
  renderer.setPixelRatio(pr);
  renderer.setSize(cssW, cssH, false);
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  shared.post.setSize(v.x, v.y);
  return pr;
};
// the lens reflection: one finished viewfinder frame (also used to warm the viewfinder's shaders up)
const REFLECT_W = MOBILE ? 960 : 1600;
shared.scratchRT = new THREE.WebGLRenderTarget(REFLECT_W, Math.round(REFLECT_W * 9 / 16), { depthBuffer: false });
shared.scratchRT.texture.generateMipmaps = false;

const perf = new PerfMonitor(renderer, { mobile: MOBILE });
perf.track(postTargets(shared.post));
perf.track(() => [{ label: 'reflection', bytes: shared.scratchRT.width * shared.scratchRT.height * 4 }]);
perf.onBudget((s, over) => {
  // shed pixels first; memory is mostly render targets, which scale with the pixel count
  if (cfg.perf.renderScale > 0.55) {
    cfg.perf.renderScale = Math.max(0.55, cfg.perf.renderScale * 0.85);
    shared.resize();
    console.warn(`[perf] render scale → ${cfg.perf.renderScale.toFixed(2)} (${over.join('; ')})`);
  }
});

let home = null, app = null;
let homeLoading = null, appLoading = null;

function loadHome(progress) {
  if (homeLoading) return homeLoading;
  homeLoading = (async () => {
    const { Home } = await import('./home.js');
    home = new Home(shared);
    await home.load('assets/models/canon-at1.glb', progress);
    home.onEnter = () => { if (state.route === 'home') navigate('viewfinder'); };
    perf.track(sceneMemory('home', () => home.scene));
    home.prints.deal(GALLERY);
    home.resize();
    home.update(0);
    try { await renderer.compileAsync(home.scene, home.camera); } catch (e) { /* compile on first draw */ }
    home.render(shared.scratchRT);   // warm the post programs up off-screen
    refreshReflection();
    return home;
  })();
  return homeLoading;
}
function loadApp(progress) {
  if (appLoading) return appLoading;
  appLoading = (async () => {
    const { App } = await import('./viewfinder.js');
    app = new App(shared);
    window.__app = app;
    await app.load(progress);
    perf.track(sceneMemory('viewfinder', () => app.world.scene));
    refreshReflection();
    return app;
  })();
  return appLoading;
}
/** Every light but sunset shows the viewfinder's sky behind the camera, so the viewfinder must be up first. */
async function homeSky() {
  if (tod === 'sunset' || app?.ready) return;
  loaderOn(true);
  try { await loadApp((p) => setProgress(0.5 + p * 0.5)); } catch (e) { console.error(e); }
  loaderOn(false);
}
function refreshReflection() {
  if (!home || !app?.ready) return;
  app.snapshot(shared.scratchRT);
  home.setWorld(app.world, app.cfg.time);    // noon and night open the home onto the viewfinder's sea and sky
  document.body.dataset.homeMode = home.mode;
  home.setReflection(shared.scratchRT.texture, shared.scratchRT.width / shared.scratchRT.height);
}

/* ───────────────────────── iris + loader ───────────────────────── */
const iris = new Iris();
iris.open.jump(0); iris.draw(0);
const intro = $('intro');
let factTimer = null, factIdx = Math.floor(Math.random() * FACTS.length);
function showFact() {
  const el = $('loaderFact');
  el.classList.remove('in');
  void el.offsetWidth;
  el.textContent = FACTS[factIdx++ % FACTS.length];
  el.classList.add('in');
}
function loaderOn(on) {
  intro.classList.toggle('loading', on);
  clearInterval(factTimer);
  if (on) { showFact(); factTimer = setInterval(showFact, 5200); }
}
function setProgress(p) { $('loaderBar').style.width = `${Math.round(p * 100)}%`; }

async function irisTo(v, fast = false) {
  iris.open.config = fast ? { tension: 170, friction: 22, mass: 1 } : { tension: 55, friction: 18, mass: 1 };
  iris.open.set(v);
  document.body.classList.toggle('iris-shut', v < 0.5);
  const t0 = performance.now();
  while (Math.abs(iris.open.value - v) > (v ? 0.04 : 0.015) && performance.now() - t0 < 2500) await wait(16);
}

/* ───────────────────────── router ───────────────────────── */
const state = { route: null, busy: false, queued: null };
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '').split(/[?#]/)[0].replace(/\/$/, '');
  return h in ROUTES ? ROUTES[h] : '404';
}
const wantsFests = () => /^#\/?achievements/.test(location.hash);
function toFests() { $('fests')?.scrollIntoView({ block: 'start' }); }
function navigate(r) {
  const hash = r === 'home' ? '#/' : `#/${r}`;
  if (location.hash !== hash) location.hash = hash; else go(r);
}

function show(route) {
  const prev = state.route;
  state.route = route;
  perf.route = IS3D(route) ? route : 'page';
  document.body.dataset.route = route;
  document.title = TITLES[route] ? `${TITLES[route]} · ${CLUB.name}` : `${CLUB.name} · ${CLUB.tagline}`;
  for (const a of qa('[data-nav]')) a.classList.toggle('on', a.dataset.nav === route);
  if (!IS3D(route)) {
    renderPage(route);
    const pg = q(`.page[data-page="${route}"]`);
    $('pages').scrollTop = 0;
    if (wantsFests()) requestAnimationFrame(toFests);
    pg?.querySelector('h1')?.focus({ preventScroll: true });
  }
  if (prev === 'home' && route !== 'home') home?.leave();
  if (prev === 'viewfinder' && route !== 'viewfinder') app?.leave();
}

async function go(route) {
  if (state.busy) { state.queued = route; return; }
  closeBox();
  if (route === state.route) { if (wantsFests()) toFests(); return; }
  state.busy = true;
  document.body.classList.add('busy');
  closeMenu();
  const from = state.route;
  try {
    if (from === null) await firstShow(route);
    else if (from === 'home' && route === 'viewfinder') await homeToViewfinder();
    else if (from === 'viewfinder' && route === 'home') await viewfinderToHome();
    else if (IS3D(route)) await to3D(route, from);
    else await toPage(route, from);
  } catch (e) {
    console.error(e);
    loaderOn(true);
    $('loaderFact').textContent = 'Something went wrong loading the scene. ' + (e.message || e);
  }
  state.busy = false;
  document.body.classList.remove('busy');
  document.body.dataset.ready = '1';
  if (state.queued && state.queued !== state.route) { const n = state.queued; state.queued = null; go(n); } else state.queued = null;
}

async function firstShow(route) {
  if (!IS3D(route)) {
    show(route);
    iris.open.jump(1); iris.draw(1);
    document.body.classList.remove('iris-shut');
    intro.classList.add('done');
    return;
  }
  loaderOn(true);
  if (route === 'home') {
    await loadHome((p) => setProgress(p * (tod === 'sunset' ? 0.95 : 0.5)));
    await homeSky();
    show('home'); home.enter(); home.z.jump(0);
    setProgress(1);
    await wait(250);
    loaderOn(false);
    intro.classList.add('done');
    irisTo(1);
    idle(() => loadApp());          // the viewfinder loads behind the home page
  } else {
    await loadApp((p) => setProgress(p));
    show('viewfinder'); app.enter();
    loaderOn(false);
    intro.classList.add('done');
    await irisTo(1);
    idle(() => loadHome());
  }
}

async function homeToViewfinder() {
  if (!home.entering) home.trigger();
  // ride the dolly into the glass, then the shutter
  const t0 = performance.now();
  while (home.z.value < 1.12 && performance.now() - t0 < 1400) await wait(16);
  shutterSound(1 / 60);
  await irisTo(0, true);
  if (!app?.ready) { loaderOn(true); await loadApp(setProgress); loaderOn(false); }
  show('viewfinder');
  app.enter();
  await wait(60);
  await irisTo(1);
}

async function viewfinderToHome() {
  shutterSound(1 / 125);
  await irisTo(0, true);
  if (!home?.ready) { loaderOn(true); await loadHome(setProgress); loaderOn(false); }
  home.prints.deal(GALLERY);
  refreshReflection();               // the lens now reflects the frame you were just looking at
  show('home');
  home.enter();
  home.pullBack();
  await wait(60);
  await irisTo(1);
}

async function to3D(route, from) {
  if (from && IS3D(from)) await irisTo(0, true);
  else { iris.open.jump(0); iris.draw(0); document.body.classList.add('iris-shut'); }
  const need = route === 'home' ? !home?.ready : !app?.ready;
  if (need) { loaderOn(true); await (route === 'home' ? loadHome(setProgress) : loadApp(setProgress)); loaderOn(false); }
  if (route === 'home') { await homeSky(); home.prints.deal(GALLERY); }
  show(route);
  if (route === 'home') { home.enter(); home.pullBack(); refreshReflection(); idle(() => loadApp()); }
  else app.enter();
  await wait(60);
  await irisTo(1);
}

async function toPage(route, from) {
  if (IS3D(from)) {
    shutterSound(1 / 250);
    await irisTo(0, true);
    show(route);
    await wait(30);
    await irisTo(1, true);
  } else {
    const pages = $('pages');
    pages.classList.add('swap');
    await wait(REDUCED ? 0 : 220);
    show(route);
    pages.classList.remove('swap');
  }
}

function idle(fn) { (window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(() => setTimeout(fn, 600), { timeout: 2500 }); }

addEventListener('hashchange', () => go(parseRoute()));

/* ───────────────────────── home input ───────────────────────── */
function bindHomeInput() {
  const ptrs = new Map();
  let pinch0 = 0, z0 = 0, downAt = 0, moved = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (state.route !== 'home' || !home) return;
    const p = ptrs.get(e.pointerId);
    if (p) { moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y); p.x = e.clientX; p.y = e.clientY; }
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      home.z.set(Math.max(0, z0 + Math.log(d / Math.max(20, pinch0)) * 0.85));
      if (home.z.target > 1.04) home.trigger();
      return;
    }
    if (e.pointerType === 'mouse' || ptrs.size === 1) home.setParallax(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
    const over = e.pointerType === 'mouse' && home.hitLens(e.clientX, e.clientY);
    if (e.pointerType === 'mouse') home.prints.hover = over ? -1 : home.hitPrint(e.clientX, e.clientY);
    canvas.style.cursor = over ? 'zoom-in' : home.prints.hover >= 0 ? 'pointer' : 'default';
    $('lensTarget').classList.toggle('hover', over);
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (state.route !== 'home') return;
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downAt = performance.now(); moved = 0;
    if (e.pointerType !== 'mouse' && home && ptrs.size === 1) home.prints.hover = home.hitLens(e.clientX, e.clientY) ? -1 : home.hitPrint(e.clientX, e.clientY);   // a finger picks it up too
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); z0 = home?.z.target || 0; }
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (state.route !== 'home' || !home || ptrs.size) return;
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
    if (state.route !== 'home' || !home) return;
    e.preventDefault();
    // scroll forward (or pinch on a trackpad) moves into the lens
    const d = e.ctrlKey ? -e.deltaY * 0.01 : e.deltaY * 0.0011;
    home.zoomBy(d);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (state.route !== 'home' || !home || e.target.closest('input,textarea,a,button') || $('lbox').classList.contains('show') || document.body.classList.contains('menu-open')) return;
    if (e.key === 'Enter') home.trigger();
    else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') home.zoomBy(0.12);
    else if (e.key === 'ArrowDown' || e.key === '-') home.zoomBy(-0.12);
  });
}

/* ───────────────────────── menu ───────────────────────── */
function openMenu() {
  document.body.classList.add('menu-open');
  $('menu').setAttribute('aria-hidden', 'false');
  for (const b of qa('.menu-btn')) b.setAttribute('aria-expanded', 'true');
  $('menuFact').textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
  setTimeout(() => q('#menu a.on, #menu a')?.focus(), 50);
}
function closeMenu() {
  if (!document.body.classList.contains('menu-open')) return;
  document.body.classList.remove('menu-open');
  $('menu').setAttribute('aria-hidden', 'true');
  for (const b of qa('.menu-btn')) b.setAttribute('aria-expanded', 'false');
}
function bindMenu() {
  for (const b of qa('.menu-btn')) b.addEventListener('click', () => (document.body.classList.contains('menu-open') ? closeMenu() : openMenu()));
  $('menu').addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  // the viewfinder's logo takes you home; triple-tap still opens its debug panel
  $('brand').addEventListener('click', () => { if (state.route === 'viewfinder') navigate('home'); });
  for (const b of qa('[data-go]')) b.addEventListener('click', (e) => { e.preventDefault(); navigate(b.dataset.go); });
}

/* ───────────────────────── film grain on the HTML ───────────────────────── */
function buildGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 220;
  const g = c.getContext('2d');
  const img = g.createImageData(220, 220);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + ((Math.random() + Math.random() + Math.random() - 1.5) * 120);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  c.toBlob((b) => document.documentElement.style.setProperty('--grain', `url(${URL.createObjectURL(b)})`));
}

/* ───────────────────────── frame loop ───────────────────────── */
let last = performance.now();
const lensEl = $('lensTarget'), zoomEl = $('homeZoom'), focusEl = $('homeFocus'), tagEl = $('printTag'), tagText = q('#printTag span');
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  const t0 = performance.now();
  renderer.info.reset();
  if (iris.update(dt)) iris.draw(Math.max(0, iris.open.value));
  const r = state.route;
  if (document.hidden) return;
  if (r === 'home' && home?.ready && home.active) {
    const z = home.update(dt);
    home.render(null);
    // the camera hints: brackets that track the lens, and a focus scale on the side
    const s = home.screenOfLens();
    const size = Math.max(54, s.r * 2.6);
    lensEl.style.transform = `translate(${s.x - size / 2}px, ${s.y - size / 2}px)`;
    lensEl.style.width = lensEl.style.height = `${size}px`;
    lensEl.style.opacity = String(Math.max(0, 1 - z * 1.4));
    zoomEl.style.setProperty('--z', Math.min(1, z).toFixed(3));
    focusEl.textContent = home.focusM < 1 ? `${(home.focusM * 100).toFixed(0)} cm` : `${home.focusM.toFixed(2)} m`;
    document.body.style.setProperty('--homeZ', Math.min(1, z).toFixed(3));
    const tag = home.prints.labelAt(home.camera);
    tagEl.classList.toggle('on', !!tag);
    if (tag) {
      tagEl.style.transform = `translate(${tag.x}px, ${tag.y}px)`;
      const label = home.prints.photos[home.prints.hover]?.title || 'Open photo';
      if (tagText.textContent !== label) tagText.textContent = label;
    }
  } else if (r === 'viewfinder' && app?.ready && app.active) {
    app.frame(dt);
  }
  if (IS3D(r)) perf.frame(dt * 1000);
  perf.cpuMs = performance.now() - t0;
}

/* ───────────────────────── boot ───────────────────────── */
addEventListener('resize', () => { if (state.route === 'home') home?.resize(); else if (state.route === 'viewfinder') app?.resize(); });
addEventListener('error', (e) => console.error('[site]', e.message, e.filename, e.lineno));
addEventListener('unhandledrejection', (e) => console.error('[site]', e.reason));
document.addEventListener('visibilitychange', () => { last = performance.now(); });

buildGrain();
bindMenu();
bindHomeInput();
bindPageUI({ navigate });
shared.resize();
requestAnimationFrame(loop);
go(parseRoute());
window.__site = { state, shared, perf, navigate, get home() { return home; }, get app() { return app; } };
