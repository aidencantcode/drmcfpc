import * as THREE from '../assets/vendor/three-0.170.0/three.module.min.js';
import { loadSettings, STOCKS, FORMATS, TIMES, deepMerge, deepClone } from './config.js';
import { Spring, SPRING } from './spring.js';
import { finalUniformsFor } from './post.js';
import { World } from './world.js';
import { TIERS } from './quality.js';
import { UI, fmtDist } from './ui.js';
import { Debug } from './debug.js';
import { shutterSound, makePrint } from './capture.js';

const DEG = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const SHUTTERS = [1/8000, 1/6400, 1/5000, 1/4000, 1/3200, 1/2500, 1/2000, 1/1600, 1/1250, 1/1000, 1/800, 1/640, 1/500, 1/400, 1/320, 1/250, 1/200, 1/160, 1/125, 1/100, 1/80, 1/60, 1/50, 1/40, 1/30, 1/25, 1/20, 1/15, 1/13, 1/10, 1/8, 1/6, 1/5, 1/4, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.3, 1.6, 2, 2.5, 3.2, 4, 5, 6, 8, 10, 13, 15, 20, 25, 30];

/**
 * The viewfinder: the painted Yanmen Pass seen through a camera.
 * It shares the renderer, canvas and post chain with the home page (one WebGL context for the whole site),
 * loads in the background while the home page is up, and only renders while it is the active route.
 */
export class App {
  constructor(shared) {
    this.shared = shared;
    this.cfg = shared.cfg;
    const tq = new URLSearchParams(location.search).get('time');
    if (tq && TIMES[tq]) this.cfg.time = tq;
    this.canvas = shared.canvas;
    this.renderer = shared.renderer;
    this.det = shared.det;
    this.tier = shared.tier;
    this.adaptive = shared.adaptive;
    this.post = shared.post;
    this.active = false;
    this.ready = false;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 1500);
    this.world = new World(this.renderer, this.tier);
    this.afMode = 'AF-S';
    this.frameNo = 1;
    this.prints = [];
    this.dirty = true;
    this.time = 0;
    this.skyTime = 0;
    this.lapse = { on: false, hold: 0 };
    this.lastHeavy = 0;
    this.heavyMs = 16;

    const L = this.cfg.lens;
    this.s = {
      yaw: new Spring(0, SPRING.smooth),
      pitch: new Spring(0, SPRING.smooth),
      focal: new Spring(Math.log(L.focal * 1.35), SPRING.slow),
      N: new Spring(Math.log2(L.aperture), SPRING.smooth),
      focus: new Spring(Math.log(1.0), SPRING.focus),
      ev: new Spring(L.ev, SPRING.smooth),
    };
    this.ui = new UI(this);
    this.debug = new Debug(this);
    this.ui.setStock(this.cfg.film.stock);
    this.ui.setTime(this.cfg.time);
    this.ev100 = TIMES[this.cfg.time]?.ev100 ?? 12.3;
    this.setTime(this.cfg.time, true);
    this.ui.setFormat(L.format);
  }

  /** Load the scene and warm every shader up, without showing anything (runs behind the home page). */
  load(onProgress) {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      await this.world.load(this.tier.model, (p) => onProgress?.(p * 0.9));
      await this.world.loadCloudManifest(this.cfg);
      this.setupRig();
      this.world.buildNight(this.target);
      this.bindInput();
      if (new URLSearchParams(location.search).has('lapse')) this.toggleLapse(true);
      // compile the terrain / sky / glow programs off the main thread where the browser allows it
      try { await this.renderer.compileAsync(this.world.scene, this.camera); } catch (e) { /* older browsers: compiles on first draw */ }
      this.update(0);
      this.withScene(() => this.renderFrame(true, this.shared.scratchRT));
      const z = this.post.pick(new THREE.Vector2(0.5, 0.4));
      this.focusUv = new THREE.Vector2(0.5, 0.4);
      this.cfg.lens.focus = +(z ?? 30).toFixed(2);
      this.s.focus.jump(Math.log(this.cfg.lens.focus));
      onProgress?.(1);
      this.ready = true;
    })();
    return this.loading;
  }

  /** The post chain is shared: point its glow layer at this scene while we render. */
  withScene(fn) {
    const g = this.post.glowScene;
    this.post.glowScene = this.world.glowScene;
    try { return fn(); } finally { this.post.glowScene = g; }
  }

  /** Render one finished frame of the viewfinder into a render target (the home camera's lens reflection). */
  snapshot(target) {
    if (!this.ready) return false;
    const a = this.camera.aspect;
    this.camera.aspect = target.width / target.height;
    this.update(0);
    this.withScene(() => this.renderFrame(true, target));
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    return true;
  }

  /** Becomes the active route: the opening focus pull, as if the shutter just opened. */
  enter(instant = false) {
    this.active = true;
    this.resize();
    this.ui.layout();
    this.post.glowScene = this.world.glowScene;
    this.s.focal.jump(Math.log(this.cfg.lens.focal * (instant ? 1 : 1.35)));
    this.s.focus.jump(Math.log(instant ? this.cfg.lens.focus : 1.0));
    this.dirty = true;
    if (!instant) setTimeout(() => {
      this.s.focus.set(Math.log(this.cfg.lens.focus));
      this.s.focal.set(Math.log(this.cfg.lens.focal));
    }, 350);
    this.ui.showHint?.();
    if (new URLSearchParams(location.search).has('debug')) this.debug.open();
  }
  leave() {
    this.active = false;
    this.dragging = false;
    if (this.debug.gui) this.debug.close();
  }

  setupRig() {
    const w = this.world;
    this.camera.position.copy(w.startPos);
    this.camera.quaternion.copy(w.startQuat);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(w.startQuat);
    const ray = new THREE.Raycaster(w.startPos, fwd, 0.5, 200);
    const hit = ray.intersectObject(w.terrain, false)[0];
    this.target = hit ? hit.point.clone() : w.startPos.clone().addScaledVector(fwd, 30);
    this.offset0 = w.startPos.clone().sub(this.target);
  }

  /* ───── public controls used by the UI ───── */
  crop() { return FORMATS[this.cfg.lens.format].gauge / 36; }
  markDirty() { this.dirty = true; }
  dialValue(k) {
    const L = this.cfg.lens;
    return { aperture: L.aperture, focal: L.focal, focus: L.focus, iso: L.iso, ev: L.ev }[k];
  }
  setDialValue(k, v, animate = true) {
    const L = this.cfg.lens;
    const go = (sp, val) => (animate ? sp.set(val) : sp.jump(val));
    if (k === 'aperture') { L.aperture = +v.toFixed(2); go(this.s.N, Math.log2(L.aperture)); }
    else if (k === 'focal') { this.setFocal(v, animate); }
    else if (k === 'focus') { L.focus = v; this.s.focus.config = animate ? SPRING.focus : SPRING.snappy; go(this.s.focus, Math.log(v)); }
    else if (k === 'iso') { L.iso = Math.round(v); }
    else if (k === 'ev') { L.ev = Math.round(v * 10) / 10; go(this.s.ev, L.ev); }
    this.dirty = true;
  }
  setFocal(f, animate = true) {
    const c = this.crop();
    this.cfg.lens.focal = clamp(f, 14 * c, 200 * c);
    (animate ? this.s.focal.set.bind(this.s.focal) : this.s.focal.jump.bind(this.s.focal))(Math.log(this.cfg.lens.focal));
    this.dirty = true;
  }
  setStock(k) {
    const st = STOCKS[k]; if (!st) return;
    deepMerge(this.cfg, deepClone({ film: st.film, halation: st.halation, lensfx: st.lensfx }));
    this.cfg.film.stock = k;
    this.cfg.lens.iso = st.iso;
    this.ui.setStock(k);
    this.ui.toast(st.label);
    this.dirty = true;
  }
  // Time of day: ease every number and colour from the current look to the preset
  setTime(k, instant = false, duration = 2.6, fromLapse = false) {
    const preset = TIMES[k]; if (!preset) return;
    if (!fromLapse && this.lapse.on) this.toggleLapse(false);
    this.cfg.time = k;
    this.shared.onTime?.(k);
    this.ui.setTime(k);
    if (!instant) this.ui.toast(preset.label);
    const from = {}, to = {};
    for (const grp of ['sun', 'sky', 'clouds', 'fog', 'light', 'film', 'sea', 'night']) {
      if (!preset[grp]) continue;
      from[grp] = {}; to[grp] = {};
      for (const key in preset[grp]) { from[grp][key] = this.cfg[grp][key]; to[grp][key] = preset[grp][key]; }
    }
    const ev0 = this.ev100;
    this.timeTween = { from, to, t: instant ? 1 : 0, ev0, ev1: preset.ev100, dur: duration };
    this.stepTime(0);
  }
  stepTime(dt) {
    const tw = this.timeTween; if (!tw) return false;
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    const e = tw.t < 0.5 ? 4 * tw.t ** 3 : 1 - Math.pow(-2 * tw.t + 2, 3) / 2;
    const ca = new THREE.Color(), cb = new THREE.Color();
    for (const grp in tw.to) for (const key in tw.to[grp]) {
      const a = tw.from[grp][key], b = tw.to[grp][key];
      if (typeof b === 'number') this.cfg[grp][key] = a + (b - a) * e;
      else if (typeof b === 'string' && b[0] === '#') this.cfg[grp][key] = '#' + ca.set(a).lerp(cb.set(b), e).getHexString();
    }
    this.ev100 = tw.ev0 + (tw.ev1 - tw.ev0) * e;
    this.dirty = true;
    if (tw.t >= 1) { this.timeTween = null; this.debug.refresh?.(); }
    return true;
  }
  /** Time-lapse: sunrise → noon → sunset → night → …, clouds racing. */
  toggleLapse(on = !this.lapse.on) {
    this.lapse.on = on;
    this.lapse.hold = 0;
    this.ui.setLapse(on);
    this.ui.toast(on ? 'TIME-LAPSE' : 'TIME-LAPSE OFF');
  }
  stepLapse(dt) {
    const L = this.lapse;
    this.skyTime += dt * (L.on ? this.cfg.lapse.skySpeed : 1);
    if (!L.on || this.timeTween) return L.on;
    L.hold += dt;
    if (L.hold >= this.cfg.lapse.hold) {
      L.hold = 0;
      const ks = Object.keys(TIMES);
      this.setTime(ks[(ks.indexOf(this.cfg.time) + 1) % ks.length], false, this.cfg.lapse.blend, true);
    }
    return true;
  }
  setFormat(k) {
    const old = FORMATS[this.cfg.lens.format].gauge, nw = FORMATS[k].gauge;
    this.cfg.lens.format = k;
    // keep the same field of view: a bigger negative needs a longer lens (and gets shallower depth of field)
    const f = this.cfg.lens.focal * nw / old;
    this.cfg.lens.focal = f;
    this.s.focal.jump(Math.log(f));
    this.ui.setFormat(k);
    this.ui.toast(`${FORMATS[k].label} · ${Math.round(f)}mm`);
    this.dirty = true;
  }
  applyQuality() {
    const name = this.cfg.perf.quality === 'auto' ? this.det.tier : this.cfg.perf.quality;
    this.tier = TIERS[name];
    this.post.setTier(this.tier);
    this.resize();
  }
  viewDir() { return new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion); }

  resize() {
    this.pr = this.shared.resize(this.tier.viewScale);
    this.camera.aspect = innerWidth / innerHeight;
    this.dirty = true;
  }

  /* ───── input ───── */
  bindInput() {
    const el = this.canvas;
    const ptrs = new Map();
    let downT = 0, downX = 0, downY = 0, moved = 0, longT = null, lastTap = 0, pinch0 = 0, focal0 = 0, mid0 = null;
    const k = () => this.cfg.view.dragSpeed * (this.camera.fov / innerHeight) * 0.9;

    el.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      el.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.ui.hideHint();
      if (ptrs.size === 1) {
        downT = performance.now(); downX = e.clientX; downY = e.clientY; moved = 0;
        clearTimeout(longT);
        longT = setTimeout(() => { if (moved < 8) this.lockAt(e.clientX, e.clientY); }, 550);
      } else if (ptrs.size === 2) {
        clearTimeout(longT);
        const [a, b] = [...ptrs.values()];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y); focal0 = this.cfg.lens.focal; mid0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    });
    el.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId); if (!p || !this.active) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 1) {
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 8) clearTimeout(longT);
        const v = this.cfg.view;
        this.s.yaw.config = SPRING.snappy; this.s.pitch.config = SPRING.snappy;
        this.s.yaw.set(clamp(this.s.yaw.target - dx * k(), -v.yawLimit, v.yawLimit));
        this.s.pitch.set(clamp(this.s.pitch.target + dy * k(), -v.pitchDown, v.pitchUp));
        this.dragging = true;
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.setFocal(focal0 * d / Math.max(10, pinch0), true);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const v = this.cfg.view;
        this.s.yaw.set(clamp(this.s.yaw.target - (mid.x - mid0.x) * k(), -v.yawLimit, v.yawLimit));
        this.s.pitch.set(clamp(this.s.pitch.target + (mid.y - mid0.y) * k(), -v.pitchDown, v.pitchUp));
        mid0 = mid; moved = 99;
      }
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      clearTimeout(longT);
      this.dragging = false;
      this.s.yaw.config = SPRING.smooth; this.s.pitch.config = SPRING.smooth;
      if (this.active && ptrs.size === 0 && moved < 8 && performance.now() - downT < 450) {
        const now = performance.now();
        if (now - lastTap < 300) { this.s.yaw.set(0); this.s.pitch.set(0); this.ui.toast('Reset view'); }
        else this.focusAt(downX, downY);
        lastTap = now;
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.ui.hideHint();
      if (e.shiftKey || e.altKey) {
        const vals = [0.95, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
        let i = vals.findIndex((v) => v >= this.cfg.lens.aperture - 1e-3);
        i = clamp(i + Math.sign(e.deltaY || e.deltaX), 0, vals.length - 1);
        this.setDialValue('aperture', vals[i]);
      } else {
        this.setFocal(this.cfg.lens.focal * Math.exp(-e.deltaY * 0.0012));
      }
    }, { passive: false });

    addEventListener('keydown', (e) => {
      if (!this.active || e.target.closest?.('.lil-gui') || e.metaKey || e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === 'd') this.debug.toggle();
      else if (key === ' ' || key === 'enter') { e.preventDefault(); this.shutter(); }
      else if (key === 'g') $('btnGrid').click();
      else if (key === '[' || key === ']') this.onWheelAperture(key === ']' ? 1 : -1);
      else if (key === '-' || key === '=' || key === '+') this.setFocal(this.cfg.lens.focal * (key === '-' ? 0.85 : 1.18));
      else if (key === 'f') this.focusAt(innerWidth / 2, innerHeight / 2);
      else if (/^[1-5]$/.test(key)) this.setStock(Object.keys(STOCKS)[+key - 1]);
      else if (key === 'l') this.toggleLapse();
      else if (key === 't') { const ks = Object.keys(TIMES); this.setTime(ks[(ks.indexOf(this.cfg.time) + 1) % ks.length]); }
    });

    // triple-tap the logo for the debug panel on phones
    let taps = []; $('brand').addEventListener('pointerdown', () => {
      const now = performance.now(); taps = taps.filter((t) => now - t < 700); taps.push(now);
      if (taps.length >= 3) { taps = []; this.debug.toggle(); }
    });
  }
  onWheelAperture(dir) {
    const vals = [0.95, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
    let i = vals.findIndex((v) => v >= this.cfg.lens.aperture - 1e-3);
    this.setDialValue('aperture', vals[clamp(i + dir, 0, vals.length - 1)]);
  }

  screenUv(x, y) { return new THREE.Vector2(x / innerWidth, 1 - y / innerHeight); }

  focusAt(x, y) {
    this.ui.showFocus(x, y);
    this.focusUv = this.screenUv(x, y);
    if (this.afMode === 'MF') return;
    this.locked = false; this.ui.lock(false);
    const z = this.post.pick(this.focusUv);
    this.setDialValue('focus', z ?? 1000, true);
    navigator.vibrate?.(6);
  }
  lockAt(x, y) {
    this.focusAt(x, y);
    this.locked = true;
    this.ui.lock(true);
    navigator.vibrate?.([8, 40, 8]);
  }

  shutterSeconds() {
    const L = this.cfg.lens;
    const N = Math.pow(2, this.s.N.value);
    const t = (N * N) / Math.pow(2, this.ev100 + Math.log2(L.iso / 100) - L.ev);
    let best = SHUTTERS[0];
    for (const s of SHUTTERS) if (Math.abs(Math.log(s / t)) < Math.abs(Math.log(best / t))) best = s;
    return best;
  }
  fmtShutter(s) { return s >= 0.3 ? (s >= 1 ? s + '"' : s.toFixed(1) + '"') : '1/' + Math.round(1 / s); }

  shutter() {
    const s = this.shutterSeconds();
    shutterSound(s);
    navigator.vibrate?.(12);
    const fl = $('flash');
    fl.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 260 + Math.min(400, s * 1000), easing: 'ease-out' });
    this.captureNext = true;
  }

  capture() {
    const L = this.cfg.lens;
    const info = {
      stock: STOCKS[this.cfg.film.stock]?.label || '', frame: this.frameNo++, format: L.format,
      N: +Math.pow(2, this.s.N.value).toFixed(1), shutter: this.fmtShutter(this.shutterSeconds()), iso: L.iso,
      focal: Math.round(Math.exp(this.s.focal.value)), focus: fmtDist(Math.exp(this.s.focus.value)),
      date: new Date().toISOString().slice(0, 10).replace(/-/g, ' '),
    };
    const print = makePrint(this.canvas, info);
    print.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      this.prints.push(url);
      $('thumbImg').src = url;
      $('thumb').classList.add('has');
      $('thumb').animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(.2,.9,.3,1.3)' });
    }, 'image/jpeg', 0.92);
  }
  openLast() {
    const url = this.prints[this.prints.length - 1];
    if (!url) { this.ui.toast('No frames yet · press the shutter'); return; }
    $('lightboxImg').src = url;
    $('lbSave').href = url;
    $('lbSave').download = `fpc-frame-${this.frameNo - 1}.jpg`;
    $('lightbox').classList.add('show');
  }

  /* ───── frame ───── */
  update(dt) {
    this.stepLapse(dt);
    let moving = this.stepTime(dt);
    for (const k in this.s) moving = this.s[k].update(dt) || moving;
    const cfg = this.cfg;

    // orbit rig
    if (this.target) {
      const off = this.offset0.clone();
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.s.yaw.value * DEG);
      const right = new THREE.Vector3().crossVectors(off, new THREE.Vector3(0, 1, 0)).normalize();
      off.applyAxisAngle(right, -this.s.pitch.value * DEG);
      this.camera.position.copy(this.target).add(off);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.target);
      const hh = cfg.view.handheld;
      if (hh > 0) {
        const t = this.time;
        const e = new THREE.Euler(
          (Math.sin(t * 0.9) * 0.6 + Math.sin(t * 2.3) * 0.25) * hh * 0.004,
          (Math.sin(t * 0.7 + 1.3) * 0.6 + Math.sin(t * 1.9) * 0.2) * hh * 0.004,
          Math.sin(t * 0.5 + 0.4) * hh * 0.002);
        this.camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(e));
        moving = true;
      }
    }
    const gauge = FORMATS[cfg.lens.format].gauge;
    this.camera.filmGauge = gauge;
    this.camera.setFocalLength(Math.exp(this.s.focal.value));
    this.camera.near = 0.1; this.camera.far = 1500;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    this.world.update(cfg, this.camera, this.time, this.skyTime);
    if (this.world.shadowDirty) { this.world.renderShadow(); this.dirty = true; }
    return moving;
  }

  sunScreen() {
    const d = this.world.sunDiscDir;
    const front = d.dot(this.viewDir());
    const p = this.camera.position.clone().addScaledVector(d, 500).project(this.camera);
    const off = Math.max(Math.abs(p.x), Math.abs(p.y));
    const vis = THREE.MathUtils.smoothstep(front, 0.05, 0.3) * (1 - THREE.MathUtils.smoothstep(off, 1.3, 2.4));
    return { uv: new THREE.Vector2(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5), vis };
  }

  lensState() {
    const cfg = this.cfg;
    const size = Math.sqrt(this.post.w * this.post.h);
    return {
      focal: Math.exp(this.s.focal.value), N: Math.pow(2, this.s.N.value), focusM: Math.exp(this.s.focus.value),
      gauge: FORMATS[cfg.lens.format].gauge, maxCoc: cfg.dof.maxBlur * size / 1200, boost: cfg.dof.boost,
    };
  }

  finalUniforms(sun, lens) {
    return finalUniformsFor(this.cfg, this.post, {
      time: this.time, lens, aspect: this.camera.aspect, raysVis: sun.vis, evStops: this.s.ev.value,
      iso: this.cfg.lens.iso, formatGrain: FORMATS[this.cfg.lens.format].grain,
    });
  }

  renderFrame(forceHeavy = false, target = null) {
    const cfg = this.cfg;
    const lens = this.lensState();
    this.post.setLens(lens, this.camera.near, this.camera.far);
    const sun = this.sunScreen();
    const now = performance.now();
    const idle = cfg.perf.idleRefresh || this.tier.idleRefresh;
    const glow = this.world.updateGlow(cfg, this.post, this.pr, this.time);
    const animated = (cfg.clouds.procedural && cfg.clouds.speed > 0) || (cfg.sea.enabled && cfg.sea.speed > 0) || glow;
    const heavy = forceHeavy || this.dirty || this.moving || (animated && now - this.lastHeavy >= idle);
    if (heavy) {
      this.post.renderHeavy(this.world.scene, this.camera, cfg, sun.uv, sun.vis, this.time);
      this.lastHeavy = now;
      this.dirty = false;
      if (this.afMode === 'AF-C' && !this.locked && this.focusUv && this.moving && now - (this.lastAF || 0) > 120) {
        this.lastAF = now;
        const z = this.post.pick(this.focusUv);
        if (z) { this.cfg.lens.focus = z; this.s.focus.config = SPRING.focus; this.s.focus.set(Math.log(z)); }
      }
    }
    this.post.renderFinal(cfg, this.finalUniforms(sun, lens), target);

    // dust motes in the light, sized by the same lens
    if (cfg.dust.enabled && cfg.perf.view === 'final') {
      const u = this.world.dustMat.uniforms;
      const pc = this.post.cocUniforms[0];
      for (const k of ['uFocal', 'uApertureD', 'uFocus', 'uPxPerMm', 'uMaxCoc', 'uCocBoost', 'uNear', 'uFar']) u[k].value = pc[k].value;
      u.uMaxCoc.value = pc.uMaxCoc.value * 1.6;
      u.uTime.value = this.time; u.uDpr.value = this.pr; u.uSize.value = cfg.dust.size;
      u.tDepth.value = this.post.depthTex; u.uInvRes.value.set(1 / this.post.w, 1 / this.post.h);
      u.uColor.value.set(cfg.sun.color).lerp(new THREE.Color(1, 0.95, 0.85), 0.4);
      u.uStrength.value = cfg.dust.strength * (0.35 + 0.65 * sun.vis);
      this.world.dust.geometry.setDrawRange(0, cfg.dust.count);
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.world.dustScene, this.camera);
    }
    if (this.captureNext && !target) { this.captureNext = false; this.capture(); }
    return heavy;
  }

  /** Something is being moved, so every frame counts; otherwise sea, clouds and grain are fine at 30 fps. */
  get lively() { return !!(this.moving || this.dragging || this.dirty || this.timeTween || this.lapse.on || this.captureNext || this.debug.gui); }

  /** One frame while the viewfinder is the active route (the site owns requestAnimationFrame). */
  frame(dt) {
    this.time += dt;
    this.moving = this.update(dt);
    const heavy = this.renderFrame();
    if (heavy && this.cfg.perf.adaptive && this.moving) {
      this.shared.tune(dt * 1000);
    }
    const N = Math.pow(2, this.s.N.value);
    this.ui.update(dt, {
      N, shutter: this.fmtShutter(this.shutterSeconds()), iso: this.cfg.lens.iso, ev: this.s.ev.value,
      focal: Math.exp(this.s.focal.value), focus: Math.exp(this.s.focus.value),
    });
    this.ui.level(this.dragging, this.s.pitch.value);
    this.debug.tick(dt, { ms: dt * 1000, w: this.post.w, h: this.post.h, tier: this.tier.name, scale: this.adaptive.scale, gpu: this.det.gpu || '' });
  }
}
