import { STOCKS, FORMATS } from './config.js';
import { Spring, SPRING } from './spring.js';

const $ = (id) => document.getElementById(id);
const thirds = (a, b) => { const o = []; for (let v = a; v <= b + 1e-6; v += 1 / 3) o.push(Math.round(v * 3) / 3); return o; };

export const DIALS = {
  aperture: { values: [0.95, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22],
              major: [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22], fmt: (v) => 'ƒ' + v, label: (v) => v },
  focal:    { values: [14, 16, 18, 20, 24, 28, 30, 35, 40, 45, 50, 55, 60, 70, 75, 85, 90, 100, 105, 120, 135, 150, 180, 200],
              major: [14, 24, 35, 50, 85, 135, 200], fmt: (v) => Math.round(v) + 'mm', label: (v) => v, continuous: true },
  focus:    { values: [0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 70, 100, 150, 250, 1000],
              major: [1, 2, 5, 10, 20, 50, 100, 1000], fmt: fmtDist, label: (v) => (v >= 1000 ? '∞' : v), continuous: true },
  iso:      { values: [50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200],
              major: [100, 200, 400, 800, 1600, 3200], fmt: (v) => 'ISO ' + v, label: (v) => v },
  ev:       { values: thirds(-3, 3), major: [-3, -2, -1, 0, 1, 2, 3], fmt: fmtEv, label: (v) => (v > 0 ? '+' + v : v) },
};

export function fmtDist(m) {
  if (m >= 999) return '∞';
  if (m < 10) return m.toFixed(1) + ' m';
  return Math.round(m) + ' m';
}
export function fmtEv(v) {
  const s = Math.abs(v) < 0.05 ? '±' : v > 0 ? '+' : '−';
  return s + Math.abs(v).toFixed(1);
}

// interpolate a value from a fractional index (log-space for continuous dials)
function valueAt(d, fi) {
  const v = d.values, n = v.length;
  fi = Math.max(0, Math.min(n - 1, fi));
  const i = Math.floor(fi), t = fi - i;
  if (i >= n - 1) return v[n - 1];
  if (!d.continuous) return v[Math.round(fi)];
  return Math.exp(Math.log(v[i]) * (1 - t) + Math.log(v[i + 1]) * t);
}
function indexOf(d, value) {
  const v = d.values;
  if (value <= v[0]) return 0;
  for (let i = 0; i < v.length - 1; i++) {
    if (value <= v[i + 1]) {
      if (!d.continuous) return Math.abs(value - v[i]) < Math.abs(value - v[i + 1]) ? i : i + 1;
      return i + (Math.log(value) - Math.log(v[i])) / (Math.log(v[i + 1]) - Math.log(v[i]));
    }
  }
  return v.length - 1;
}

export class UI {
  constructor(app) {
    this.app = app;
    this.key = 'aperture';
    this.spacing = 13;
    this.dialPos = new Spring(0, SPRING.snappy, 1e-3);
    this.dialDragging = false;
    this.focusSpring = new Spring(0, SPRING.snappy, 1e-3);
    this.focusOpacity = 0;
    this.focusIdleAt = 0;
    this.lastVals = {};
    this.buildStocks();
    this.bindReadout();
    this.bindDial();
    this.bindButtons();
    this.bindSun();
    this.select('aperture');
    this.resizeDial();
    addEventListener('resize', () => this.layout());
    this.measureControls();
  }

  /** Re-measure: the viewfinder is built while hidden behind the home page, so sizes are only known once shown. */
  layout() {
    if (!$('controls').offsetWidth) return;
    this.resizeDial();
    this.measureControls();
  }

  measureControls() {
    const h = $('controls').getBoundingClientRect().height;
    document.documentElement.style.setProperty('--controls-h', Math.round(h - 30) + 'px');
  }

  /* ───── stock carousel ───── */
  buildStocks() {
    const wrap = $('stocks');
    for (const [k, s] of Object.entries(STOCKS)) {
      const b = document.createElement('button');
      b.textContent = s.label; b.dataset.k = k;
      b.onclick = () => this.app.setStock(k);
      wrap.appendChild(b);
    }
  }
  setStock(k) {
    for (const b of $('stocks').children) b.classList.toggle('on', b.dataset.k === k);
    const on = $('stocks').querySelector('.on');
    on?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  /* ───── readout / dial selection ───── */
  bindReadout() {
    for (const b of $('readout').querySelectorAll('button')) {
      b.onclick = () => {
        if (b.dataset.k === 'shutter') { this.toast('Aperture priority · shutter is automatic'); return; }
        this.select(b.dataset.k);
      };
    }
  }
  select(key) {
    this.key = key;
    for (const b of $('readout').querySelectorAll('button')) b.classList.toggle('active', b.dataset.k === key);
    this.dialPos.jump(indexOf(DIALS[key], this.app.dialValue(key)));
    this.drawDial();
  }

  bindDial() {
    const el = $('dial');
    let lastX = 0, vel = 0, lastT = 0;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.dialDragging = true; lastX = e.clientX; vel = 0; lastT = performance.now();
      this.dialPos.jump(this.dialPos.value);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dialDragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      const now = performance.now(); vel = dx / Math.max(1, now - lastT); lastT = now;
      this.moveDial(-dx / this.spacing);
    });
    const end = () => {
      if (!this.dialDragging) return;
      this.dialDragging = false;
      const d = DIALS[this.key];
      let target = this.dialPos.value - vel * 6;
      if (!d.continuous) target = Math.round(target);
      target = Math.max(0, Math.min(d.values.length - 1, target));
      this.dialPos.set(target);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = DIALS[this.key];
      const step = Math.sign(e.deltaY || e.deltaX);
      const base = d.continuous ? this.dialPos.value : Math.round(this.dialPos.target);
      this.dialPos.set(Math.max(0, Math.min(d.values.length - 1, base + step)));
    }, { passive: false });
  }

  moveDial(di) {
    const d = DIALS[this.key];
    const v = Math.max(0, Math.min(d.values.length - 1, this.dialPos.value + di));
    this.dialPos.jump(v);
    this.emitDial();
  }

  emitDial() {
    const d = DIALS[this.key];
    const fi = this.dialPos.value;
    const val = valueAt(d, fi);
    const detent = Math.round(fi);
    if (detent !== this.lastDetent) { this.lastDetent = detent; navigator.vibrate?.(3); }
    this.app.setDialValue(this.key, val, !this.dialDragging);
  }

  resizeDial() {
    const c = $('dialCanvas');
    const r = c.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    this.dialDpr = dpr;
    this.measureControls();
    this.drawDial();
  }

  drawDial() {
    const c = $('dialCanvas'); const g = c.getContext('2d');
    const dpr = this.dialDpr || 1, W = c.width / dpr, H = c.height / dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const d = DIALS[this.key];
    const cx = W / 2, pos = this.dialPos.value;
    g.font = '500 10px -apple-system, "SF Pro Text", Inter, system-ui, sans-serif';
    g.textAlign = 'center';
    for (let i = 0; i < d.values.length; i++) {
      const x = cx + (i - pos) * this.spacing;
      if (x < -20 || x > W + 20) continue;
      const v = d.values[i];
      const major = d.major.includes(v);
      const near = Math.abs(i - pos) < 0.5;
      g.fillStyle = near ? '#ffd60a' : major ? 'rgba(243,237,226,0.9)' : 'rgba(243,237,226,0.42)';
      const th = major ? 14 : 8;
      g.fillRect(x - 0.5, 4, 1, th);
      if (major) {
        g.fillStyle = near ? '#ffd60a' : 'rgba(243,237,226,0.7)';
        g.fillText(String(d.label(v)), x, 34);
      }
    }
  }

  /* ───── buttons ───── */
  bindButtons() {
    $('btnGrid').onclick = () => { const on = $('vfGrid').classList.toggle('on'); $('btnGrid').classList.toggle('on', on); };
    $('btnFormat').onclick = () => {
      const keys = Object.keys(FORMATS);
      const next = keys[(keys.indexOf(this.app.cfg.lens.format) + 1) % keys.length];
      this.app.setFormat(next);
    };
    $('btnAF').onclick = () => {
      const modes = ['AF-S', 'AF-C', 'MF'];
      this.app.afMode = modes[(modes.indexOf(this.app.afMode) + 1) % modes.length];
      $('btnAF').textContent = this.app.afMode;
      this.toast({ 'AF-S': 'Single AF · tap to focus', 'AF-C': 'Continuous AF · tracks the focus point', 'MF': 'Manual focus · use the dial' }[this.app.afMode]);
      if (this.app.afMode === 'MF') this.select('focus');
    };
    for (const b of $('lenses').children) b.onclick = () => this.app.setFocal(+b.dataset.f * this.app.crop());
    $('shutter').onclick = () => this.app.shutter();
    for (const b of $('times').children) b.onclick = () => (b.dataset.t ? this.app.setTime(b.dataset.t) : this.app.toggleLapse());
    $('thumb').onclick = () => this.app.openLast();
    $('lbClose').onclick = () => $('lightbox').classList.remove('show');
    $('lightbox').onclick = (e) => { if (e.target.id === 'lightbox') $('lightbox').classList.remove('show'); };
  }
  setFormat(k) { $('btnFormat').textContent = FORMATS[k].label; }
  setTime(k) { for (const b of $('times').children) if (b.dataset.t) b.classList.toggle('on', b.dataset.t === k); }
  setLapse(on) { $('btnLapse').classList.toggle('on', on); }

  /* ───── focus square + exposure sun ───── */
  showFocus(x, y) {
    this.focusX = x; this.focusY = y;
    const el = $('vfFocus');
    el.style.left = x + 'px'; el.style.top = y + 'px';
    this.focusSpring.jump(1.45); this.focusSpring.set(1);
    this.focusOpacity = 1;
    this.focusIdleAt = performance.now() + 2600;
  }
  bindSun() {
    const el = $('vfSun');
    let y0 = 0, ev0 = 0, on = false;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); el.setPointerCapture(e.pointerId); on = true; y0 = e.clientY; ev0 = this.app.cfg.lens.ev; this.focusIdleAt = Infinity; });
    el.addEventListener('pointermove', (e) => {
      if (!on) return;
      const ev = Math.max(-3, Math.min(3, ev0 - (e.clientY - y0) / 45));
      this.app.setDialValue('ev', Math.round(ev * 10) / 10, false);
    });
    const end = () => { on = false; this.focusIdleAt = performance.now() + 2600; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  lock(on) { $('vfLock').classList.toggle('show', on); }
  hideHint() { $('hint').classList.add('hide'); clearTimeout(this.hintTimer); }
  showHint() { if (this.hintShown) return; this.hintShown = true; $('hint').classList.remove('hide'); this.hintTimer = setTimeout(() => this.hideHint(), 9000); }
  toast(msg) {
    const t = $('vfToast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.remove('show'), 1600);
  }
  level(show, pitch) {
    const el = $('vfLevel');
    el.classList.toggle('show', show);
    el.classList.toggle('flat', Math.abs(pitch) < 0.8);
    el.querySelector('em').style.transform = `translateY(${Math.max(-30, Math.min(30, pitch * 3))}px)`;
  }

  /* ───── per-frame ───── */
  update(dt, s) {
    // readouts (only touch the DOM when text changes)
    const set = (id, txt) => { if (this.lastVals[id] !== txt) { this.lastVals[id] = txt; $(id).textContent = txt; } };
    set('roAperture', 'ƒ' + (+s.N.toFixed(1)));
    set('roShutter', s.shutter);
    set('roIso', String(s.iso));
    set('roEv', fmtEv(s.ev));
    set('roFocal', Math.round(s.focal) + 'mm');
    set('roFocus', fmtDist(s.focus));

    const eq = s.focal / this.app.crop();
    let best = null, bd = 1e9;
    for (const b of $('lenses').children) { const d = Math.abs(Math.log(+b.dataset.f / eq)); if (d < bd) { bd = d; best = b; } }
    for (const b of $('lenses').children) b.classList.toggle('on', b === best && bd < 0.04);

    // dial follows external changes when idle
    if (!this.dialDragging) {
      if (this.dialPos.update(dt)) { this.emitDial(); this.drawDial(); }
      else {
        const want = indexOf(DIALS[this.key], this.app.dialValue(this.key));
        if (Math.abs(want - this.dialPos.value) > 0.02) { this.dialPos.jump(want); this.drawDial(); }
      }
    } else this.drawDial();

    // focus square
    const el = $('vfFocus');
    this.focusSpring.update(dt);
    if (performance.now() > this.focusIdleAt) this.focusOpacity += (0.38 - this.focusOpacity) * Math.min(1, dt * 3);
    el.style.opacity = this.focusOpacity.toFixed(3);
    el.style.transform = `scale(${this.focusSpring.value.toFixed(4)})`;
    const sunY = Math.max(-1, Math.min(1, -s.ev / 3)) * 40;
    $('vfSun').querySelector('.vf-sun-icon').style.transform = `translateY(${sunY}px)`;
  }
}

/* ───── opening iris (7 blades) ───── */
export class Iris {
  constructor() {
    this.svg = $('iris');
    this.closed = true;
    this.blades = 7;
    this.open = new Spring(0, { tension: 55, friction: 18, mass: 1 }, 1e-3);
    this.draw(0);
  }
  draw(t) {
    const n = this.blades;
    const R = 4 + t * 230;
    const rot = (1 - t) * 0.9;
    const pts = [];
    for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; pts.push([Math.cos(a) * R, Math.sin(a) * R]); }
    let d = 'M-400,-400H400V400H-400Z M' + pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' L') + 'Z';
    let lines = '';
    for (let i = 0; i < n; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n];
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
      lines += `<path d="M${x2.toFixed(2)},${y2.toFixed(2)} L${(x2 + dx / L * 500).toFixed(2)},${(y2 + dy / L * 500).toFixed(2)}" fill="none"/>`;
    }
    this.svg.innerHTML = `<path d="${d}" fill-rule="evenodd"/>${lines}`;
  }
  update(dt) {
    if (this.open.update(dt)) this.draw(Math.max(0, this.open.value));
    return !this.open.idle;
  }
}
