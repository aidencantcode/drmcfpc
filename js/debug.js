// Debug / art-direction panel. Toggle with the D key, ?debug in the URL, or triple-tap the logo.
import { STOCKS, FORMATS, TIMES, saveSettings, clearSettings } from './config.js';

export class Debug {
  constructor(app) {
    this.app = app;
    this.gui = null;
    this.stats = null;
    this.frames = 0; this.acc = 0; this.fps = 0;
  }

  toggle() { this.gui ? this.close() : this.open(); }

  close() {
    this.gui.destroy(); this.gui = null;
    this.stats.remove(); this.stats = null;
    this.drop?.remove(); this.drop = null;
  }

  async open() {
    if (this.opening) return;
    this.opening = true;
    const { default: GUI } = await import('https://cdn.jsdelivr.net/npm/lil-gui@0.20.0/dist/lil-gui.esm.min.js');       // only when someone opens the panel
    this.opening = false;
    const app = this.app, cfg = app.cfg;
    const dirty = () => app.markDirty();
    const gui = this.gui = new GUI({ title: 'Art direction · D to hide', width: 300 });

    const top = {
      copy: () => this.copy(JSON.stringify(cfg, null, 2), 'Settings JSON copied'),
      save: () => { saveSettings(cfg); app.ui.toast('Saved in this browser'); },
      download: () => this.download(JSON.stringify(cfg, null, 2), 'fpc-settings.json'),
      reset: () => { clearSettings(); location.reload(); },
    };
    gui.add(top, 'copy').name('📋 Copy settings JSON');
    gui.add(top, 'save').name('💾 Save in browser');
    gui.add(top, 'download').name('⬇ Download JSON');
    gui.add(top, 'reset').name('↺ Reset to defaults');

    const perf = gui.addFolder('Performance & views');
    perf.add(cfg.perf, 'view', ['final', 'scene', 'paint', 'tensor', 'coc', 'bokeh', 'rays', 'bloom']).name('show pass').onChange(dirty);
    perf.add(cfg.perf, 'quality', ['auto', 'high', 'medium', 'low', 'min']).onChange(() => app.applyQuality());
    perf.add(cfg.perf, 'renderScale', 0.3, 1.5, 0.05).name('render scale').onChange(() => app.resize());
    perf.add(cfg.perf, 'adaptive').name('adaptive resolution');
    perf.add(cfg.perf, 'idleRefresh', 0, 1000, 10).name('idle refresh ms (0=tier)');

    const lens = gui.addFolder('Lens & camera');
    lens.add(cfg.lens, 'focal', 14, 200, 1).name('focal mm').listen().onChange((v) => app.setFocal(v, true));
    lens.add(cfg.lens, 'aperture', 0.95, 22, 0.1).name('ƒ-number').listen().onChange((v) => app.setDialValue('aperture', v, true));
    lens.add(cfg.lens, 'focus', 0.6, 1000, 0.1).name('focus m').listen().onChange((v) => app.setDialValue('focus', v, true));
    lens.add(cfg.lens, 'iso', 50, 3200, 1).listen().onChange(dirty);
    lens.add(cfg.lens, 'ev', -3, 3, 0.1).name('EV comp').listen().onChange(dirty);
    lens.add(cfg.lens, 'format', Object.keys(FORMATS)).listen().onChange((v) => app.setFormat(v));
    lens.add(cfg.view, 'yawLimit', 0, 90, 1).name('orbit yaw limit');
    lens.add(cfg.view, 'pitchUp', 0, 45, 1).name('orbit pitch up');
    lens.add(cfg.view, 'pitchDown', 0, 45, 1).name('orbit pitch down');
    lens.add(cfg.view, 'dragSpeed', 0.2, 3, 0.05).name('drag speed');
    lens.add(cfg.view, 'handheld', 0, 2, 0.05).name('handheld sway');
    lens.close();

    gui.add(cfg, 'time', Object.keys(TIMES)).name('time of day').listen().onChange((k) => app.setTime(k));
    const sun = gui.addFolder('Sun');
    sun.add(cfg.sun, 'lightAz', -180, 180, 0.5).name('light azimuth').onChange(dirty);
    sun.add(cfg.sun, 'lightEl', -5, 80, 0.5).name('light elevation').onChange(dirty);
    sun.add(cfg.sun, 'intensity', 0, 15, 0.05).onChange(dirty);
    sun.addColor(cfg.sun, 'color').onChange(dirty);
    sun.add(cfg.sun, 'discAz', -90, 90, 0.25).name('disc azimuth').onChange(dirty);
    sun.add(cfg.sun, 'discEl', -15, 45, 0.25).name('disc elevation').onChange(dirty);
    sun.add(cfg.sun, 'discSize', 0.1, 5, 0.05).name('disc size°').onChange(dirty);
    sun.add(cfg.sun, 'discIntensity', 0, 200, 1).name('disc intensity').onChange(dirty);

    const sky = gui.addFolder('Sky');
    for (const k of ['zenith', 'horizon', 'glow', 'haze']) sky.addColor(cfg.sky, k).onChange(dirty);
    sky.add(cfg.sky, 'horizonDip', -25, 10, 0.25).name('horizon dip°').onChange(dirty);
    sky.add(cfg.sky, 'span', 2, 90, 0.5).name('gradient span°').onChange(dirty);
    sky.add(cfg.sky, 'glowIntensity', 0, 6, 0.05).name('glow').onChange(dirty);
    sky.add(cfg.sky, 'glowFalloff', 0.5, 20, 0.1).name('glow falloff').onChange(dirty);
    sky.add(cfg.sky, 'exposure', 0, 4, 0.05).onChange(dirty);
    sky.close();

    const cl = gui.addFolder('Clouds');
    cl.add(cfg.clouds, 'procedural').onChange(dirty);
    cl.add(cfg.clouds, 'cover', 0, 1, 0.01).onChange(dirty);
    cl.add(cfg.clouds, 'softness', 0.01, 0.8, 0.01).onChange(dirty);
    cl.add(cfg.clouds, 'scale', 0.2, 6, 0.05).onChange(dirty);
    cl.add(cfg.clouds, 'speed', 0, 0.1, 0.001).onChange(dirty);
    cl.add(cfg.clouds, 'opacity', 0, 1, 0.01).onChange(dirty);
    cl.add(cfg.clouds, 'lit', 0, 4, 0.05).onChange(dirty);
    cl.addColor(cfg.clouds, 'shade').onChange(dirty);
    cl.add(cfg.clouds, 'rim', 0, 8, 0.05).name('silver lining').onChange(dirty);
    cl.add(cfg.clouds, 'cardOpacity', 0, 1, 0.01).name('PNG opacity').onChange(dirty);
    cl.add(cfg.clouds, 'cardBrightness', 0, 4, 0.05).name('PNG brightness').onChange(dirty);
    cl.add(cfg.clouds, 'cardRim', 0, 6, 0.05).name('PNG rim light').onChange(dirty);
    cl.add(cfg.clouds, 'cardHaze', 0, 1, 0.01).name('PNG haze').onChange(dirty);
    this.cardFolder = cl.addFolder('PNG cards (drag & drop PNGs onto the page)');
    this.cardFolder.add({ copy: () => this.copy(JSON.stringify({ cards: app.world.cards.map(({ file, az, el, size, rotation, opacity, flip }) => ({ file, az: +az.toFixed(2), el: +el.toFixed(2), size: +size.toFixed(2), rotation, opacity, flip })) }, null, 2), 'clouds.json copied') }, 'copy').name('📋 Copy clouds.json');
    this.refreshCards();
    cl.close();

    const sea = gui.addFolder('Sea & fog bank');
    sea.add(cfg.sea, 'enabled').onChange(dirty);
    sea.add(cfg.sea, 'level', -6, 3, 0.05).name('horizon (deg)').onChange(dirty);
    sea.addColor(cfg.sea, 'color').name('water').listen().onChange(dirty);
    sea.add(cfg.sea, 'scale', 0.1, 6, 0.05).name('wave size').onChange(dirty);
    sea.add(cfg.sea, 'waves', 0, 1.5, 0.01).name('wave steepness').listen().onChange(dirty);
    sea.add(cfg.sea, 'speed', 0, 4, 0.05).onChange(dirty);
    sea.add(cfg.sea, 'glint', 0, 200, 1).name('sun glint').listen().onChange(dirty);
    sea.add(cfg.sea, 'sharpness', 50, 4000, 10).name('glint tightness').onChange(dirty);
    sea.add(cfg.sea, 'sparkle', 0, 4, 0.05).name('shimmer sparkle').onChange(dirty);
    sea.add(cfg.sea, 'haze', 0, 0.1, 0.001).name('distance haze').listen().onChange(dirty);
    sea.add(cfg.sea, 'fogBank', 0, 1, 0.01).name('fog bank').listen().onChange(dirty);
    sea.add(cfg.sea, 'bankHeight', 0.2, 8, 0.05).name('bank height (deg)').listen().onChange(dirty);
    sea.addColor(cfg.sea, 'bankColor').name('bank colour').listen().onChange(dirty);
    sea.close();

    const nf = gui.addFolder('Night & time-lapse');
    nf.add({ lapse: () => app.toggleLapse() }, 'lapse').name('⏱ Toggle time-lapse (L)');
    nf.add(cfg.lapse, 'hold', 0, 15, 0.1).name('lapse hold (s)');
    nf.add(cfg.lapse, 'blend', 0.5, 20, 0.1).name('lapse blend (s)');
    nf.add(cfg.lapse, 'skySpeed', 1, 40, 0.5).name('lapse cloud speed');
    nf.add(cfg.night, 'moon', 0, 1, 0.01).listen().onChange(dirty);
    nf.add(cfg.night, 'stars', 0, 1, 0.01).listen().onChange(dirty);
    nf.add(cfg.night, 'starGlow', 0, 12, 0.1).name('star brightness').onChange(dirty);
    nf.add(cfg.night, 'fireflies', 0, 1, 0.01).listen().onChange(dirty);
    nf.add(cfg.night, 'fireflyCount', 0, 400, 1).name('firefly count').onChange(dirty);
    nf.add(cfg.night, 'fireflySize', 0.2, 4, 0.05).name('firefly size').onChange(dirty);
    nf.add(cfg.night, 'fireflyGlow', 0, 30, 0.1).name('firefly glow').onChange(dirty);
    nf.addColor(cfg.night, 'fireflyColor').name('firefly colour').onChange(dirty);
    nf.add(cfg.night, 'lamps', 0, 1, 0.01).name('house lights').listen().onChange(dirty);
    nf.add(cfg.night, 'lampGlow', 0, 40, 0.1).name('lamp glow').onChange(dirty);
    nf.add(cfg.night, 'lampLight', 0, 4, 0.05).name('lamp light on walls').onChange(dirty);
    nf.add(cfg.night, 'lampRange', 0.5, 12, 0.1).name('lamp range (m)').onChange(dirty);
    nf.add(cfg.night, 'villageGlow', 0, 30, 0.1).name('distant lights').onChange(dirty);
    nf.addColor(cfg.night, 'lampColor').name('lamp colour').onChange(dirty);
    nf.close();

    const light = gui.addFolder('Terrain light');
    light.addColor(cfg.light, 'sky').name('sky fill').onChange(dirty);
    light.addColor(cfg.light, 'ground').name('ground bounce').onChange(dirty);
    light.add(cfg.light, 'ambient', 0, 3, 0.01).onChange(dirty);
    light.add(cfg.light, 'wrap', 0, 1, 0.01).onChange(dirty);
    light.add(cfg.light, 'albedo', 0, 3, 0.01).onChange(dirty);
    light.add(cfg.light, 'albedoSaturation', 0, 2, 0.01).name('albedo sat').onChange(dirty);
    light.add(cfg.light, 'shadowSoftness', 0, 6, 0.05).name('shadow soft').onChange(dirty);
    light.add(cfg.light, 'shadowStrength', 0, 1, 0.01).name('shadow strength').onChange(dirty);
    light.close();

    const fog = gui.addFolder('Fog');
    fog.addColor(cfg.fog, 'color').onChange(dirty);
    fog.addColor(cfg.fog, 'sunColor').name('sun glow').onChange(dirty);
    fog.add(cfg.fog, 'density', 0, 0.15, 0.001).onChange(dirty);
    fog.add(cfg.fog, 'heightFalloff', 0, 1, 0.005).name('height falloff').onChange(dirty);
    fog.add(cfg.fog, 'base', -30, 10, 0.1).name('base height').onChange(dirty);
    fog.add(cfg.fog, 'sunScatter', 0, 8, 0.05).name('sun scatter').onChange(dirty);
    fog.add(cfg.fog, 'anisotropy', 0, 0.95, 0.01).onChange(dirty);
    fog.close();

    const paint = gui.addFolder('Paint (Kuwahara + brush)');
    paint.add(cfg.paint, 'enabled').onChange(dirty);
    paint.add(cfg.paint, 'strength', 0, 1, 0.01).onChange(dirty);
    paint.add(cfg.paint, 'radius', 2, 10, 0.5).name('kernel radius').onChange(dirty);
    paint.add(cfg.paint, 'spacing', 0.5, 3, 0.05).name('stroke scale').onChange(dirty);
    paint.add(cfg.paint, 'sharpness', 1, 18, 0.5).name('sharpness (q)').onChange(dirty);
    paint.add(cfg.paint, 'hardness', 1, 100, 0.5).onChange(dirty);
    paint.add(cfg.paint, 'anisotropy', 0.1, 5, 0.05).name('anisotropy (α)').onChange(dirty);
    paint.add(cfg.paint, 'zeroCrossing', 0.1, 2, 0.01).name('zero crossing').onChange(dirty);
    paint.add(cfg.paint, 'zeta', 0, 2, 0.01).name('zeta (0 = auto)').onChange(dirty);
    paint.add(cfg.paint, 'tensorBlur', 0.25, 6, 0.05).name('flow smoothing').onChange(dirty);
    paint.add(cfg.paint, 'smear', 0, 1, 0.01).name('brush smear').onChange(dirty);
    paint.add(cfg.paint, 'strokeLength', 1, 30, 0.5).name('stroke length').onChange(dirty);
    paint.add(cfg.paint, 'relief', 0, 2, 0.01).name('impasto relief').onChange(dirty);
    paint.add(cfg.paint, 'bristle', 0, 2, 0.01).onChange(dirty);
    paint.add(cfg.paint, 'canvas', 0, 1, 0.01).name('canvas weave').onChange(dirty);

    const rays = gui.addFolder('God rays');
    rays.add(cfg.rays, 'enabled').onChange(dirty);
    rays.add(cfg.rays, 'strength', 0, 4, 0.01).onChange(dirty);
    rays.add(cfg.rays, 'density', 0.1, 1.5, 0.01).name('length').onChange(dirty);
    rays.add(cfg.rays, 'decay', 0.8, 1, 0.001).onChange(dirty);
    rays.add(cfg.rays, 'threshold', 0, 4, 0.01).onChange(dirty);
    rays.add(cfg.rays, 'radius', 0.05, 2, 0.01).name('source radius').onChange(dirty);
    rays.addColor(cfg.rays, 'color').onChange(dirty);
    rays.close();

    const dof = gui.addFolder('Depth of field');
    dof.add(cfg.dof, 'enabled').onChange(dirty);
    dof.add(cfg.dof, 'maxBlur', 4, 60, 1).name('max blur px').onChange(dirty);
    dof.add(cfg.dof, 'boost', 0, 6, 0.05).name('boost (1 = real)').onChange(dirty);
    dof.add(cfg.dof, 'sharpBias', 0, 4, 0.05).name('sharp threshold').onChange(dirty);
    dof.close();

    const hal = gui.addFolder('Halation & bloom');
    hal.add(cfg.halation, 'strength', 0, 3, 0.01).name('halation').listen().onChange(dirty);
    hal.add(cfg.halation, 'threshold', 0, 4, 0.01).onChange(dirty);
    hal.add(cfg.halation, 'radius', 0, 1, 0.01).onChange(dirty);
    hal.add(cfg.halation, 'edge', 0, 2, 0.01).name('edge hug').onChange(dirty);
    hal.addColor(cfg.halation, 'color').listen().onChange(dirty);
    hal.add(cfg.bloom, 'strength', 0, 1, 0.005).name('bloom').onChange(dirty);
    hal.add(cfg.bloom, 'radius', 0.3, 1.2, 0.01).name('bloom radius').onChange(dirty);

    const film = gui.addFolder('Film emulation');
    film.add(cfg.film, 'stock', Object.keys(STOCKS)).listen().onChange((k) => app.setStock(k));
    film.add(cfg.film, 'exposure', 0.1, 4, 0.01).onChange(dirty);
    film.add(cfg.film, 'temperature', -1, 1, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'todShift', -1, 1, 0.01).name('time-of-day WB').listen().onChange(dirty);
    film.add(cfg.film, 'todSplit', 0, 1.5, 0.01).name('time-of-day split').listen().onChange(dirty);
    film.add(cfg.film, 'tint', -1, 1, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'contrast', 0.5, 1.8, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'saturation', 0, 2, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'crosstalk', -0.5, 1, 0.01).name('dye crosstalk').listen().onChange(dirty);
    film.add(cfg.film, 'toe', 0, 1, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'shoulder', 0.3, 1.5, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'blackLift', 0, 0.2, 0.001).name('black lift').listen().onChange(dirty);
    film.addColor(cfg.film, 'shadowTint').name('shadow tint').listen().onChange(dirty);
    film.addColor(cfg.film, 'highlightTint').name('highlight tint').listen().onChange(dirty);
    film.add(cfg.film, 'split', 0, 1.5, 0.01).name('split toning').listen().onChange(dirty);
    film.add(cfg.film, 'fade', 0, 1, 0.01).listen().onChange(dirty);
    film.add(cfg.film, 'bw').name('black & white').listen().onChange(dirty);

    const fx = gui.addFolder('Grain & lens');
    fx.add(cfg.lensfx, 'grain', 0, 2, 0.01).listen().onChange(dirty);
    fx.add(cfg.lensfx, 'grainSize', 0.3, 4, 0.05).name('grain size').onChange(dirty);
    fx.add(cfg.lensfx, 'grainColor', 0, 1, 0.01).name('grain colour').listen().onChange(dirty);
    fx.add(cfg.lensfx, 'grainFps', 1, 60, 1).name('grain fps');
    fx.add(cfg.lensfx, 'vignette', 0, 1.5, 0.01).onChange(dirty);
    fx.add(cfg.lensfx, 'optical', 0, 2, 0.01).name('optical vignetting').onChange(dirty);
    fx.add(cfg.lensfx, 'aberration', 0, 3, 0.01).name('chromatic ab.').onChange(dirty);
    fx.add(cfg.lensfx, 'weave', 0, 2, 0.01).name('gate weave');
    fx.add(cfg.lensfx, 'flicker', 0, 0.1, 0.001);

    const dust = gui.addFolder('Dust in the light');
    dust.add(cfg.dust, 'enabled');
    dust.add(cfg.dust, 'count', 0, 600, 1);
    dust.add(cfg.dust, 'strength', 0, 3, 0.01);
    dust.add(cfg.dust, 'size', 0.3, 3, 0.01);
    dust.close();

    // stats overlay
    this.stats = document.createElement('div');
    this.stats.className = 'debug-stats';
    document.body.appendChild(this.stats);

    // drag & drop PNG clouds
    this.drop = document.createElement('div');
    this.drop.className = 'drop-hint';
    this.drop.textContent = 'DROP PNG TO ADD A CLOUD CARD AT THE VIEW CENTRE';
    document.body.appendChild(this.drop);
    if (!this.dropBound) {
      this.dropBound = true;
      addEventListener('dragover', (e) => { if (!this.gui) return; e.preventDefault(); this.drop?.classList.add('show'); });
      addEventListener('dragleave', () => this.drop?.classList.remove('show'));
      addEventListener('drop', async (e) => {
        if (!this.gui) return;
        e.preventDefault(); this.drop?.classList.remove('show');
        for (const f of e.dataTransfer.files) {
          if (!/image\/(png|webp)/.test(f.type)) continue;
          const { az, el } = app.world.azElFromDir(app.viewDir());
          await app.world.addCard({ url: URL.createObjectURL(f), file: f.name, az, el: Math.max(el, 2), size: 30 }, cfg);
          app.markDirty();
          this.refreshCards();
          app.ui.toast(`Added ${f.name} · put it in assets/clouds/`);
        }
      });
    }
  }

  refresh() { this.gui?.controllersRecursive().forEach((c) => c.updateDisplay()); }

  refreshCards() {
    if (!this.cardFolder) return;
    for (const f of [...this.cardFolder.folders]) f.destroy();
    const app = this.app;
    for (const c of app.world.cards) {
      const f = this.cardFolder.addFolder(c.file);
      const re = () => { app.world.placeCard(c); app.markDirty(); };
      f.add(c, 'az', -180, 180, 0.25).onChange(re);
      f.add(c, 'el', -10, 80, 0.25).onChange(re);
      f.add(c, 'size', 2, 160, 0.5).name('size°').onChange(re);
      f.add(c, 'rotation', -180, 180, 1).onChange(re);
      f.add(c, 'opacity', 0, 1, 0.01).onChange(() => app.markDirty());
      f.add(c, 'flip').onChange(re);
      f.add({ rm: () => { app.world.removeCard(c); this.refreshCards(); app.markDirty(); } }, 'rm').name('remove');
      f.close();
    }
  }

  copy(text, msg) {
    (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => this.app.ui.toast(msg)).catch(() => this.download(text, 'fpc-settings.json'));
  }
  download(text, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  tick(dt, info) {
    if (!this.stats) return;
    this.frames++; this.acc += dt;
    if (this.acc > 0.5) { this.fps = this.frames / this.acc; this.frames = 0; this.acc = 0;
      this.stats.textContent = `${this.fps.toFixed(0)} fps  ${info.ms.toFixed(1)} ms\n${info.w}×${info.h}  tier ${info.tier}  scale ${info.scale.toFixed(2)}\n${info.gpu.slice(0, 48)}`;
    }
  }
}
