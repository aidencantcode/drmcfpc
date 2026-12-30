// Site shell: a hash router with shutter (iris) transitions, the fun-fact loader, the menu, and the content pages
// built from data.js. The two 3D pages live in js/stage.js, which is only fetched when one of them is opened.
import { loadSettings, TIMES } from './config.js';
import { Iris } from './ui.js';
import { shutterSound } from './capture.js';
import { CLUB, FACTS } from './data.js';
import { renderPage, bindPageUI, closeBox } from './pages.js';

const $ = (id) => document.getElementById(id);
const q = (s, r = document) => r.querySelector(s);
const qa = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const PARAMS = new URLSearchParams(location.search);
const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const net = navigator.connection;
/** Data saver, 2G or a very small phone: the home keeps its photo, and 3D loads only when the visitor asks for it. */
const FRUGAL = !!net?.saveData || /2g/.test(net?.effectiveType || '') || navigator.deviceMemory < 1;

const ROUTES = { '': 'home', home: 'home', viewfinder: 'viewfinder', achievements: 'about', gallery: 'gallery', panel: 'panel', about: 'about', contact: 'contact' };   // achievements: old links land on the fests
const IS3D = (r) => r === 'home' || r === 'viewfinder';
const TITLES = { home: '', viewfinder: 'Viewfinder', gallery: 'Gallery', panel: 'Executive Panel', about: 'About', contact: 'Contact', 404: 'Out of focus', nolens: 'Viewfinder' };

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
const cfg = loadSettings();
let storedTod = null;
try { storedTod = localStorage.getItem(TOD_KEY); } catch (e) { /* private mode */ }
cfg.time = [PARAMS.get('time'), storedTod, cfg.time].find((k) => TIMES[k]) || 'sunset';
setTod(cfg.time, false);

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
let beat = 0;                       // when loading last moved forward
function setProgress(p) { beat = performance.now(); $('loaderBar').style.width = `${Math.round(p * 100)}%`; }

async function irisTo(v, fast = false) {
  iris.open.config = fast ? { tension: 170, friction: 22, mass: 1 } : { tension: 55, friction: 18, mass: 1 };
  iris.open.set(v);
  document.body.classList.toggle('iris-shut', v < 0.5);
  const t0 = performance.now();
  while (Math.abs(iris.open.value - v) > (v ? 0.04 : 0.015) && performance.now() - t0 < 2500) await wait(16);
}

/* ───────────────────────── the 3D stage, on demand ───────────────────────── */
const state = { route: null, busy: false, queued: null };
let stage = null, stageLoading = null;
let no3d = false;                   // this device can't (or just failed to) run the 3D: photo home, no viewfinder
function webgl2() {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    return !!c.getContext('webgl2');
  } catch (e) { return false; }
}
function getStage() {
  return stageLoading ||= (async () => {
    if (PARAMS.has('no3d') || !webgl2()) throw new Error('WebGL 2 is not available');
    const { createStage } = await import('./stage.js');
    return stage = createStage({
      state, cfg, params: PARAMS, mobile: MOBILE, onTime: setTod, tod: () => tod, navigate, busyLoader: loaderOn, progress: setProgress,
      onLost: () => { no3d = true; if (state.route === 'home') photoHome(true); else if (state.route === 'viewfinder') recover(); },
      onRestored: () => { if (IS3D(state.route)) recover(); },
    });
  })();
}
/** The GPU was taken away (phones do this to pages in the background): start afresh, but never in a loop. */
function recover() {
  if (document.hidden) { document.addEventListener('visibilitychange', recover, { once: true }); return; }
  let before = 0;
  try { before = +sessionStorage.getItem('fpc-recover') || 0; sessionStorage.setItem('fpc-recover', Date.now()); } catch (e) { before = Date.now(); }
  if (Date.now() - before > 60000) location.reload();
  else if (state.route === 'viewfinder') show('nolens');
  else photoHome(true);
}
const loadHome = async (p) => (await getStage()).loadHome(p);
const loadApp = async (p) => (await getStage()).loadApp(p);
const homeReady = () => !!stage?.home?.ready && !stage.dead;
const appReady = () => !!stage?.app?.ready && !stage.dead;
/** Loading that has not moved for 40 s counts as failed, so nobody is left staring at the loader. */
function orStall(job) {
  beat = performance.now();
  let timer;
  const stall = new Promise((_, no) => { timer = setInterval(() => { if (performance.now() - beat > 40000) no(new Error('Loading stalled')); }, 1000); });
  return Promise.race([job, stall]).finally(() => clearInterval(timer));
}
/** The home as a photograph: shown at once on phones, and wherever 3D can't run. */
let waking = 0;
function photoHome(on, fade = false) {
  const b = document.body.classList;
  clearTimeout(waking);
  b.toggle('waking', fade);
  if (fade) waking = setTimeout(() => b.remove('waking'), 1000);
  b.toggle('still', on);
  if (on) document.body.dataset.homeMode = tod === 'sunset' ? 'studio' : tod;
}
/** Swap the photograph for the live scene once it is ready. */
async function wakeHome() {
  try {
    await loadHome();
    await stage.homeSky(true);
    if (state.route !== 'home' || state.busy || stage.dead) return;      // moved on meanwhile: it is ready for the way back
    stage.refreshReflection();
    stage.home.enter(); stage.home.z.jump(0);
    await wait(120);                                       // a few frames drawn before it fades in
    if (state.route !== 'home' || stage.dead) return;
    photoHome(false, true);
    idle(() => stage.warmApp());
  } catch (e) { console.warn('[site] staying with the photo home:', e.message || e); no3d = true; }
}

/* ───────────────────────── router ───────────────────────── */
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '').split(/[?#]/)[0].replace(/\/$/, '');
  return Object.prototype.hasOwnProperty.call(ROUTES, h) ? ROUTES[h] : '404';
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
  if (prev === 'home' && route !== 'home') stage?.home?.leave();
  if (prev === 'viewfinder' && route !== 'viewfinder') stage?.app?.leave();
}

async function go(route) {
  if (state.busy) { state.queued = route; return; }
  closeBox();
  if (route === 'viewfinder' && no3d) route = 'nolens';
  if (route === state.route) { if (wantsFests()) toFests(); return; }
  state.busy = true;
  document.body.classList.add('busy');
  closeMenu();
  const from = state.route;
  try {
    if (from === null) await firstShow(route);
    else if (route === 'home' && (no3d || (MOBILE && !homeReady()))) { await toPage('home', from); if (!no3d && !FRUGAL) idle(wakeHome); }
    else if (from === 'home' && route === 'viewfinder') await homeToViewfinder();
    else if (from === 'viewfinder' && route === 'home') await viewfinderToHome();
    else if (IS3D(route)) await to3D(route, from);
    else await toPage(route, from);
  } catch (e) {
    // whatever went wrong with the 3D, the visitor still gets a page
    console.warn('[site] 3D unavailable:', e.message || e);
    no3d = true;
    loaderOn(false);
    intro.classList.add('done');
    if (route === 'home') photoHome(true);
    show(route === 'viewfinder' ? 'nolens' : route);
    await irisTo(1, true);
  }
  state.busy = false;
  document.body.classList.remove('busy');
  document.body.dataset.ready = '1';
  if (state.queued && state.queued !== state.route) { const n = state.queued; state.queued = null; go(n); } else state.queued = null;
}

async function firstShow(route) {
  // content pages, and the home on a phone, are readable straight away
  if (!IS3D(route) || (route === 'home' && MOBILE)) {
    if (route === 'home') photoHome(true);
    show(route);
    iris.open.jump(1); iris.draw(1);
    document.body.classList.remove('iris-shut');
    intro.classList.add('done');
    if (route === 'home' && !FRUGAL) idle(wakeHome);
    return;
  }
  loaderOn(true);
  if (route === 'home') {
    await orStall(loadHome((p) => setProgress(p * (tod === 'sunset' ? 0.95 : 0.5))).then(() => stage.homeSky()));
    show('home'); stage.home.enter(); stage.home.z.jump(0);
    setProgress(1);
    await wait(250);
    loaderOn(false);
    intro.classList.add('done');
    irisTo(1);
    idle(() => stage.warmApp());          // the viewfinder loads behind the home page
  } else {
    await orStall(loadApp(setProgress));
    show('viewfinder'); stage.app.enter();
    loaderOn(false);
    intro.classList.add('done');
    await irisTo(1);
    if (!stage.light() && !MOBILE) idle(() => loadHome().catch(() => {}));
  }
}

async function homeToViewfinder() {
  if (homeReady() && !document.body.classList.contains('still')) {
    const home = stage.home;
    if (!home.entering) home.trigger();
    // ride the dolly into the glass, then the shutter
    const t0 = performance.now();
    while (home.z.value < 1.12 && performance.now() - t0 < 1400) await wait(16);
  }
  shutterSound(1 / 60);
  await irisTo(0, true);
  if (!appReady()) { loaderOn(true); setProgress(0); await orStall(loadApp(setProgress)); loaderOn(false); }
  photoHome(false);
  show('viewfinder');
  stage.app.enter();
  await wait(60);
  await irisTo(1);
}

async function viewfinderToHome() {
  shutterSound(1 / 125);
  await irisTo(0, true);
  if (!homeReady()) { loaderOn(true); setProgress(0); await orStall(loadHome(setProgress)); loaderOn(false); }
  photoHome(false);
  stage.deal();
  stage.refreshReflection();               // the lens now reflects the frame you were just looking at
  show('home');
  stage.home.enter();
  stage.home.pullBack();
  await wait(60);
  await irisTo(1);
}

async function to3D(route, from) {
  if (from && IS3D(from)) await irisTo(0, true);
  else { iris.open.jump(0); iris.draw(0); document.body.classList.add('iris-shut'); }
  if (!(route === 'home' ? homeReady() : appReady())) {
    loaderOn(true); setProgress(0);
    await orStall(route === 'home' ? loadHome(setProgress) : loadApp(setProgress));
    loaderOn(false);
  }
  if (route === 'home') { await orStall(stage.homeSky()); stage.deal(); }
  photoHome(false);
  show(route);
  if (route === 'home') { stage.home.enter(); stage.home.pullBack(); stage.refreshReflection(); idle(() => stage.warmApp()); }
  else stage.app.enter();
  await wait(60);
  await irisTo(1);
}

/** Pages that need no 3D (the photo home counts as one). */
async function toPage(route, from) {
  const live = IS3D(from) && !document.body.classList.contains('still');
  if (live) {
    shutterSound(1 / 250);
    await irisTo(0, true);
    if (route === 'home') photoHome(true);
    show(route);
    await wait(30);
    await irisTo(1, true);
  } else {
    const pages = $('pages');
    pages.classList.add('swap');
    await wait(REDUCED || from === 'home' ? 0 : 220);
    if (route === 'home') photoHome(true);
    show(route);
    pages.classList.remove('swap');
  }
}

function idle(fn) { (window.requestIdleCallback || ((f) => setTimeout(f, 400)))(() => setTimeout(fn, 300), { timeout: 2000 }); }

addEventListener('hashchange', () => go(parseRoute()));

/* ───────────────────────── menu ───────────────────────── */
function openMenu() {
  document.body.classList.add('menu-open');
  $('menu').setAttribute('aria-hidden', 'false');
  for (const b of qa('.menu-btn')) b.setAttribute('aria-expanded', 'true');
  $('menuFact').textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
  setTimeout(() => q('#menu a.on, #menu a')?.focus({ preventScroll: true }), 50);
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
let lastRaf = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const raf = t - lastRaf;
  lastRaf = t;
  if (iris.update(Math.min(0.05, raf / 1000))) iris.draw(Math.max(0, iris.open.value));
  if (stage && !document.hidden && IS3D(state.route)) stage.tick(t, raf);      // content pages draw nothing
}

/* ───────────────────────── boot ───────────────────────── */
document.addEventListener('visibilitychange', () => { lastRaf = performance.now(); });

bindMenu();
bindPageUI({ navigate });
requestAnimationFrame(loop);
go(parseRoute());
idle(buildGrain);
// repeat visits: photos, models and fonts come from the browser's own cache, then refresh in the background
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
window.__site = {
  state, navigate, getStage,
  get stage() { return stage; }, get shared() { return stage?.shared; }, get perf() { return stage?.perf; }, get home() { return stage?.home; }, get app() { return stage?.app; },
};
