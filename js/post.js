import * as THREE from '../assets/vendor/three-0.170.0/three.module.min.js';
import * as S from './shaders.js';

const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

const BLACK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
BLACK.needsUpdate = true;

function mat(frag, uniforms = {}, defines = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: S.FULLSCREEN_VERT, fragmentShader: frag, uniforms, defines,
    depthTest: false, depthWrite: false,
  });
}
const U = (v) => ({ value: v });

export function gauge2diag(gauge, aspect) {
  // three.js filmGauge is the larger side of the frame
  const w = aspect >= 1 ? gauge : gauge * aspect;
  const h = aspect >= 1 ? gauge / aspect : gauge;
  return Math.hypot(w, h);
}

/** Uniforms for the final film pass, shared by the viewfinder and the home page.
 *  o: { time, lens, aspect, raysVis, evStops, iso, formatGrain } */
export function finalUniformsFor(cfg, post, o) {
  const st = cfg.film, lf = cfg.lensfx;
  const isoF = 0.55 + 0.2 * Math.log2(o.iso / 100);
  const grainFrame = Math.floor(o.time * lf.grainFps);
  const wv = lf.weave * 0.6;
  const r1 = Math.sin(grainFrame * 12.9898) * 43758.5453, r2 = Math.sin(grainFrame * 78.233) * 12345.678;
  const halfDiag = 0.5 * gauge2diag(o.lens.gauge, o.aspect);
  const T = st.temperature + (st.todShift || 0);
  return {
    uSeed: grainFrame % 1000,
    uRaysColor: cfg.rays.color, uRays: cfg.rays.strength * o.raysVis,
    uBloom: cfg.bloom.strength, uHal: cfg.halation.strength, uHalEdge: cfg.halation.edge, uHalRadius: cfg.halation.radius, uHalColor: cfg.halation.color,
    uSharpBias: cfg.dof.sharpBias,
    uExposure: st.exposure * Math.pow(2, o.evStops),
    uWB: new THREE.Vector3(1 + 0.2 * T + 0.04 * st.tint, 1 - 0.08 * st.tint, 1 - 0.22 * T + 0.04 * st.tint),
    uContrast: st.contrast, uSat: st.saturation, uCross: st.crosstalk, uToe: st.toe, uShoulder: st.shoulder, uBlack: st.blackLift,
    uSplit: st.split * (st.todSplit ?? 1), uFade: st.fade, uShadowTint: st.shadowTint, uHighTint: st.highlightTint, uBW: st.bw ? 1 : 0,
    uGrain: lf.grain * isoF * Math.sqrt(o.formatGrain), uGrainSize: Math.max(0.8, lf.grainSize * o.formatGrain * (post.h / 900) * 1.3), uGrainColor: lf.grainColor,
    uVignette: lf.vignette, uOptical: lf.optical, uCA: lf.aberration,
    uWeave: new THREE.Vector2(((r1 - Math.floor(r1)) - 0.5) * wv / post.w, ((r2 - Math.floor(r2)) - 0.5) * wv / post.h),
    uFlicker: lf.flicker, uFovHalf: Math.atan(halfDiag / o.lens.focal), uApertureN: o.lens.N,
  };
}

export class Post {
  constructor(renderer, tier) {
    this.r = renderer;
    this.tier = tier;
    this.quad = new THREE.Mesh(TRI);
    this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const halfOk = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    this.type = halfOk ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.w = 0; this.h = 0;
    this.targets = [];
    this.bloom = { down: [], up: [] };
    this.buildMaterials();
  }

  buildMaterials() {
    const t = this.tier;
    const depth = { uNear: U(0.1), uFar: U(1500) };
    const coc = { uFocal: U(50), uApertureD: U(17.8), uFocus: U(20000), uPxPerMm: U(50), uMaxCoc: U(20), uCocBoost: U(1) };
    this.cocUniforms = [];
    const withCoc = (u) => { const o = { ...u, ...depth, ...Object.fromEntries(Object.entries(coc).map(([k, v]) => [k, U(v.value)])) }; this.cocUniforms.push(o); return o; };

    this.mTensor = mat(S.TENSOR_FRAG, { tInput: U(null), uTexel: U(new THREE.Vector2()) });
    this.mBlur = mat(S.BLUR9_FRAG, { tInput: U(null), uDir: U(new THREE.Vector2()) });
    this.mKuwa = mat(S.KUWAHARA_FRAG, {
      tInput: U(null), tTensor: U(null), uTexel: U(new THREE.Vector2()), uRadius: U(5), uSpacing: U(1),
      uQ: U(8), uHardness: U(8), uAlpha: U(1), uZeroCross: U(0.58), uZeta: U(0.2),
    });
    this.mBrush = mat(S.BRUSH_FRAG, {
      tPaint: U(null), tScene: U(null), tTensor: U(null), uTexel: U(new THREE.Vector2()), uRes: U(new THREE.Vector2()),
      uStep: U(8), uSmear: U(0.5), uRelief: U(0.3), uBristle: U(0.3), uCanvas: U(0.1), uStrength: U(1), uCssScale: U(1),
    }, { LIC_STEPS: t.licSteps });
    this.mRayMask = mat(S.RAYMASK_FRAG, { tColor: U(null), tDepth: U(null), uSun: U(new THREE.Vector2()), uAspect: U(1), uThreshold: U(0.5), uRadius: U(0.8), uAllDepth: U(0) });
    this.mRayBlur = mat(S.RAYBLUR_FRAG, { tInput: U(null), uSun: U(new THREE.Vector2()), uDensity: U(0.9), uDecay: U(0.96), uSeed: U(0) }, { RAY_SAMPLES: t.raySamples });
    this.mDofPrep = mat(S.DOFPREP_FRAG, withCoc({ tColor: U(null), tDepth: U(null), uTexel: U(new THREE.Vector2()) }));
    this.mDofGather = mat(S.DOFGATHER_FRAG, { tPrep: U(null), uTexel: U(new THREE.Vector2()), uMaxCoc: U(20), uRadScale: U(t.dofRadScale) }, { DOF_SAMPLES: t.dofSamples });
    this.mPrefilter = mat(S.PREFILTER_FRAG, { tInput: U(null), uThreshold: U(0.6), uKnee: U(0.5) });
    this.mDown = mat(S.DOWN_FRAG, { tInput: U(null), uTexel: U(new THREE.Vector2()) });
    this.mUp = mat(S.UP_FRAG, { tLow: U(null), tHigh: U(null), uTexel: U(new THREE.Vector2()), uRadius: U(0.8) });
    this.mFinal = mat(S.FINAL_FRAG, withCoc({
      tSharp: U(null), tBokeh: U(null), tDepth: U(null), tRays: U(BLACK), tBloom: U(BLACK), tHal: U(BLACK), tHal2: U(BLACK), tCore: U(BLACK), tDebug: U(BLACK),
      uView: U(0), uRes: U(new THREE.Vector2()), uSeed: U(0), uDofOn: U(1), uSharpBias: U(0.6),
      uRaysColor: U(new THREE.Color()), uRays: U(0), uBloom: U(0), uBloomNorm: U(1), uHal: U(0), uHalEdge: U(0.6), uHalRadius: U(0.5), uHalColor: U(new THREE.Color()),
      uExposure: U(1), uWB: U(new THREE.Vector3(1, 1, 1)), uContrast: U(1), uSat: U(1), uCross: U(0.2), uToe: U(0.1), uShoulder: U(0.9),
      uBlack: U(0.02), uSplit: U(0.3), uFade: U(0), uShadowTint: U(new THREE.Color()), uHighTint: U(new THREE.Color()), uBW: U(0),
      uGrain: U(0.3), uGrainSize: U(1), uGrainColor: U(0.3), uVignette: U(0.4), uOptical: U(1), uCA: U(0.3), uWeave: U(new THREE.Vector2()),
      uFlicker: U(0), uFovHalf: U(0.4), uApertureN: U(2.8),
    }));
    this.mPick = mat(S.PICK_FRAG, { ...depth, tDepth: U(null), uPoint: U(new THREE.Vector2(0.5, 0.5)) });
    this.pickRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.pickBuf = new Uint8Array(4);
  }

  setTier(tier) {
    this.tier = tier;
    this.mBrush.defines.LIC_STEPS = tier.licSteps; this.mBrush.needsUpdate = true;
    this.mRayBlur.defines.RAY_SAMPLES = tier.raySamples; this.mRayBlur.needsUpdate = true;
    this.mDofGather.defines.DOF_SAMPLES = tier.dofSamples; this.mDofGather.needsUpdate = true;
    this.mDofGather.uniforms.uRadScale.value = tier.dofRadScale;
    if (this.w) { const w = this.w, h = this.h; this.w = 0; this.setSize(w, h); }
  }

  rt(w, h, extra = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: this.type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: false, generateMipmaps: false, ...extra,
    });
    this.targets.push(t);
    return t;
  }

  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const t of this.targets) t.dispose();
    this.targets = [];
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    const qw = Math.ceil(w / 4), qh = Math.ceil(h / 4);

    this.depthTex = new THREE.DepthTexture(w, h);
    this.depthTex.type = THREE.UnsignedIntType;
    this.depthTex.minFilter = this.depthTex.magFilter = THREE.NearestFilter;
    this.sceneRT = this.rt(w, h, { depthBuffer: true, depthTexture: this.depthTex });
    this.tensorA = this.rt(hw, hh);
    this.tensorB = this.rt(hw, hh);
    this.paintRT = this.rt(w, h);
    this.brushRT = this.rt(w, h);
    this.rayA = this.rt(qw, qh);
    this.rayB = this.rt(qw, qh);
    this.prepRT = this.rt(hw, hh);
    this.bokehRT = this.rt(hw, hh);
    this.preRT = this.rt(hw, hh);
    this.bloom.down = []; this.bloom.up = [];
    let bw = hw, bh = hh;
    for (let i = 1; i <= this.tier.bloomLevels; i++) {
      bw = Math.max(1, Math.ceil(bw / 2)); bh = Math.max(1, Math.ceil(bh / 2));
      this.bloom.down.push(this.rt(bw, bh));
      this.bloom.up.push(this.rt(bw, bh));
    }
    this.bloomUp0 = this.rt(hw, hh);
  }

  pass(material, target) {
    this.quad.material = material;
    this.r.setRenderTarget(target);
    this.r.render(this.quad, this.cam);
  }

  // lens: { focal, N, focusM, gauge, maxCoc, boost }
  setLens(lens, near, far) {
    const longPx = Math.max(this.w, this.h);
    for (const u of this.cocUniforms) {
      u.uFocal.value = lens.focal;
      u.uApertureD.value = lens.focal / lens.N;
      u.uFocus.value = Math.max(lens.focusM * 1000, lens.focal * 1.05);
      u.uPxPerMm.value = longPx / lens.gauge;
      u.uMaxCoc.value = lens.maxCoc;
      u.uCocBoost.value = lens.boost;
      u.uNear.value = near; u.uFar.value = far;
    }
    this.mPick.uniforms.uNear.value = near; this.mPick.uniforms.uFar.value = far;
  }

  /** The expensive, view-dependent part. Skipped when nothing moved. */
  renderHeavy(scene, camera, cfg, sunUv, sunVisible, time) {
    const r = this.r;
    const w = this.w, h = this.h;
    r.setRenderTarget(this.sceneRT);
    r.clear(true, true, false);
    r.render(scene, camera);

    // painterly
    let sharp = this.sceneRT.texture;
    const p = cfg.paint;
    if (p.enabled) {
      this.mTensor.uniforms.tInput.value = this.sceneRT.texture;
      this.mTensor.uniforms.uTexel.value.set(1 / w, 1 / h);
      this.pass(this.mTensor, this.tensorA);
      const hw = this.tensorA.width, hh = this.tensorA.height;
      this.mBlur.uniforms.tInput.value = this.tensorA.texture;
      this.mBlur.uniforms.uDir.value.set(p.tensorBlur / hw, 0);
      this.pass(this.mBlur, this.tensorB);
      this.mBlur.uniforms.tInput.value = this.tensorB.texture;
      this.mBlur.uniforms.uDir.value.set(0, p.tensorBlur / hh);
      this.pass(this.mBlur, this.tensorA);

      const k = this.mKuwa.uniforms;
      const rad = Math.min(p.radius, this.tier.maxRadius) * Math.min(1, Math.sqrt(w * h / 2.0e6) * 1.15 + 0.15);
      k.tInput.value = this.sceneRT.texture; k.tTensor.value = this.tensorA.texture;
      k.uTexel.value.set(1 / w, 1 / h);
      k.uRadius.value = Math.max(2, rad);
      k.uSpacing.value = p.spacing * this.tier.spacing;
      k.uQ.value = p.sharpness; k.uHardness.value = p.hardness; k.uAlpha.value = p.anisotropy;
      k.uZeroCross.value = p.zeroCrossing; k.uZeta.value = p.zeta > 0 ? p.zeta : 1 / Math.max(2, rad);
      this.pass(this.mKuwa, this.paintRT);

      const b = this.mBrush.uniforms;
      b.tPaint.value = this.paintRT.texture; b.tScene.value = this.sceneRT.texture; b.tTensor.value = this.tensorA.texture;
      b.uTexel.value.set(1 / w, 1 / h); b.uRes.value.set(w, h);
      b.uStep.value = p.strokeLength * (h / 1000) * (8 / Math.max(1, this.tier.licSteps));
      b.uSmear.value = p.smear; b.uRelief.value = p.relief; b.uBristle.value = p.bristle; b.uCanvas.value = p.canvas;
      b.uStrength.value = p.strength; b.uCssScale.value = Math.max(0.5, h / 1000);
      this.pass(this.mBrush, this.brushRT);
      sharp = this.brushRT.texture;
    }
    this.sharpTex = sharp;

    // night glow points (fireflies, house lights, stars) go in after the paint so they stay crisp points of light,
    // but before DOF / bloom / halation so they bloom, turn to bokeh and get the film's red halo
    if (this.glowScene && this.glowScene.visible) {
      const painted = p.enabled;
      const tgt = painted ? this.brushRT : this.sceneRT;
      for (const o of this.glowScene.children) {
        const u = o.material.uniforms;
        u.uManual.value = painted ? 1 : 0;
        u.tDepth.value = painted ? this.depthTex : BLACK;   // never sample the depth texture we are drawing into
        u.uInvRes.value.set(1 / w, 1 / h);
        o.material.depthTest = !painted;
      }
      const ac = r.autoClear;
      r.autoClear = false;
      r.setRenderTarget(tgt);
      r.render(this.glowScene, camera);
      r.autoClear = ac;
    }

    // god rays
    const ry = cfg.rays;
    this.raysTex = BLACK;
    if (ry.enabled && sunVisible > 0.001) {
      const m = this.mRayMask.uniforms;
      m.tColor.value = this.sceneRT.texture; m.tDepth.value = this.depthTex;
      m.uSun.value.copy(sunUv); m.uAspect.value = w / h; m.uThreshold.value = ry.threshold; m.uRadius.value = ry.radius; m.uAllDepth.value = ry.allDepth ? 1 : 0;
      this.pass(this.mRayMask, this.rayA);
      const bl = this.mRayBlur.uniforms;
      bl.uSun.value.copy(sunUv); bl.uDecay.value = ry.decay; bl.uSeed.value = (time * 60) % 97;
      bl.tInput.value = this.rayA.texture; bl.uDensity.value = ry.density;
      this.pass(this.mRayBlur, this.rayB);
      bl.tInput.value = this.rayB.texture; bl.uDensity.value = ry.density * 0.35; bl.uSeed.value += 13;
      this.pass(this.mRayBlur, this.rayA);
      this.raysTex = this.rayA.texture;
    }

    // depth of field
    const pr = this.mDofPrep.uniforms;
    pr.tColor.value = sharp; pr.tDepth.value = this.depthTex; pr.uTexel.value.set(1 / w, 1 / h);
    this.pass(this.mDofPrep, this.prepRT);
    if (cfg.dof.enabled) {
      const g = this.mDofGather.uniforms;
      g.tPrep.value = this.prepRT.texture; g.uTexel.value.set(1 / this.prepRT.width, 1 / this.prepRT.height);
      g.uMaxCoc.value = this.cocUniforms[0].uMaxCoc.value;
      this.pass(this.mDofGather, this.bokehRT);
    }

    // highlight pyramid → bloom + halation
    const f = this.mPrefilter.uniforms;
    f.tInput.value = this.prepRT.texture; f.uThreshold.value = cfg.halation.threshold; f.uKnee.value = 0.5;
    this.pass(this.mPrefilter, this.preRT);
    let src = this.preRT;
    for (const d of this.bloom.down) {
      this.mDown.uniforms.tInput.value = src.texture;
      this.mDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.pass(this.mDown, d);
      src = d;
    }
    const n = this.bloom.down.length;
    let low = this.bloom.down[n - 1];
    const rad = cfg.bloom.radius;
    for (let i = n - 2; i >= -1; i--) {
      const high = i >= 0 ? this.bloom.down[i] : this.preRT;
      const out = i >= 0 ? this.bloom.up[i] : this.bloomUp0;
      const u = this.mUp.uniforms;
      u.tLow.value = low.texture; u.tHigh.value = high.texture; u.uTexel.value.set(1 / low.width, 1 / low.height); u.uRadius.value = rad;
      this.pass(this.mUp, out);
      low = out;
    }
    let norm = 0; for (let i = 0; i <= n; i++) norm += Math.pow(rad, i);
    this.bloomNorm = 1 / norm;
  }

  renderFinal(cfg, F, target = null) {
    const u = this.mFinal.uniforms;
    u.tSharp.value = this.sharpTex;
    u.tBokeh.value = cfg.dof.enabled ? this.bokehRT.texture : this.prepRT.texture;
    u.uDofOn.value = cfg.dof.enabled ? 1 : 0;
    u.tDepth.value = this.depthTex;
    u.tRays.value = this.raysTex;
    u.tBloom.value = this.bloomUp0.texture;
    u.tCore.value = this.preRT.texture;
    u.tHal.value = this.bloom.down[0].texture;
    u.tHal2.value = (this.bloom.down[1] || this.bloom.down[0]).texture;
    u.uBloomNorm.value = this.bloomNorm;
    u.uRes.value.set(this.w, this.h);
    Object.assign(u.uView, { value: 0 });
    const v = cfg.perf.view;
    if (v !== 'final') {
      const map = { scene: [1, this.sceneRT.texture], paint: [1, this.sharpTex], tensor: [3, this.tensorA.texture], coc: [2, BLACK], rays: [1, this.raysTex], bloom: [1, this.bloomUp0.texture], bokeh: [1, this.bokehRT.texture] };
      const [mode, tex] = map[v] || [0, BLACK];
      u.uView.value = mode; u.tDebug.value = tex;
    }
    for (const k in F) if (u[k]) { if (u[k].value && u[k].value.isColor) u[k].value.set(F[k]); else if (u[k].value && u[k].value.isVector2) u[k].value.copy(F[k]); else if (u[k].value && u[k].value.isVector3) u[k].value.copy(F[k]); else u[k].value = F[k]; }
    this.pass(this.mFinal, target);
  }

  // linear view depth (metres) at a screen uv; null for sky
  pick(uv) {
    this.mPick.uniforms.tDepth.value = this.depthTex;
    this.mPick.uniforms.uPoint.value.set(uv.x, uv.y);
    this.pass(this.mPick, this.pickRT);
    this.r.readRenderTargetPixels(this.pickRT, 0, 0, 1, 1, this.pickBuf);
    const b = this.pickBuf;
    const v = b[0] / 255 + b[1] / 65025 + b[2] / 16581375 + b[3] / 4228250625;
    const z = v * 2000;
    return z > 1400 ? null : z;
  }
}
