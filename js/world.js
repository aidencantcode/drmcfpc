import * as THREE from '../assets/vendor/three-0.170.0/three.module.min.js';
import { GLTFLoader } from '../assets/vendor/three-0.170.0/GLTFLoader.js';
import { DRACOLoader } from '../assets/vendor/three-0.170.0/DRACOLoader.js';
import * as S from './shaders.js';

const DEG = Math.PI / 180;
const U = (v) => ({ value: v });
const CLOUD_DIST = 600;
// where the house lights sit, as points on the start view (16:9, 50mm): raycast once onto the scan at load
const LAMP_UV = [[590, 318], [585, 420], [705, 408], [800, 425], [500, 458], [645, 470], [862, 396], [1110, 236]];
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class World {
  constructor(renderer, tier) {
    this.r = renderer;
    this.tier = tier;
    this.scene = new THREE.Scene();
    this.dustScene = new THREE.Scene();
    this.glowScene = new THREE.Scene();
    this.lampPos = Array.from({ length: 8 }, () => new THREE.Vector3(0, -1e4, 0));
    this.baseFwd = new THREE.Vector3(0, 0, -1);
    this.baseRight = new THREE.Vector3(1, 0, 0);
    this.sunLightDir = new THREE.Vector3(0, 1, 0);
    this.sunDiscDir = new THREE.Vector3(0, 0.1, -1).normalize();
    this.cards = [];
    this.shadowDirty = true;

    // uniforms shared by terrain, sky and cloud cards so fog and sun always agree
    this.fog = {
      uFogColor: U(new THREE.Color()), uFogSunColor: U(new THREE.Color()), uFogSunDir: U(this.sunDiscDir),
      uFogSun: U(1), uFogG: U(0.7),
    };
    this.sunColor = U(new THREE.Color());
  }

  async load(url, onProgress) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(new URL('../assets/vendor/three-0.170.0/draco/', import.meta.url).href);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    const gltf = await loader.loadAsync(url, (e) => { if (e.total) onProgress?.(e.loaded / e.total); });
    draco.dispose();
    gltf.scene.updateMatrixWorld(true);

    let mesh = null;
    gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    const cam = gltf.cameras[0];
    this.startPos = new THREE.Vector3(); this.startQuat = new THREE.Quaternion();
    if (cam) { cam.getWorldPosition(this.startPos); cam.getWorldQuaternion(this.startQuat); }
    else { this.startPos.set(-12.8, -0.58, -20.75); }

    const map = mesh.material.map || mesh.material.emissiveMap;
    map.colorSpace = THREE.SRGBColorSpace;
    // the baked atlas has thousands of small islands: mip levels would bleed their gutters into dark speckles
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    map.anisotropy = 1;
    map.needsUpdate = true;

    const geo = mesh.geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    this.bounds = geo.boundingSphere;

    // heading frame from the Blender camera
    this.baseFwd.set(0, 0, -1).applyQuaternion(this.startQuat);
    this.baseFwd.y = 0; this.baseFwd.normalize();
    this.baseRight.set(-this.baseFwd.z, 0, this.baseFwd.x);

    this.setupShadow(geo);
    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: S.TERRAIN_VERT, fragmentShader: S.TERRAIN_FRAG, side: THREE.DoubleSide,
      uniforms: {
        ...this.fog,
        map: U(map),
        uSunDir: U(this.sunLightDir), uSunColor: this.sunColor, uSunIntensity: U(4),
        uSkyAmb: U(new THREE.Color()), uGroundAmb: U(new THREE.Color()), uAmbient: U(0.5), uWrap: U(0.3),
        uAlbedo: U(1), uAlbedoSat: U(1),
        uShadowMap: U(this.shadowRT.depthTexture), uShadowMatrix: U(this.shadowMatrix),
        uShadowTexel: U(new THREE.Vector2(1 / this.tier.shadowSize, 1 / this.tier.shadowSize)),
        uShadowSoft: U(1.5), uShadowStrength: U(0.85),
        uFogDensity: U(0.02), uFogFalloff: U(0.15), uFogBase: U(-12),
        uLampPos: U(this.lampPos), uLampCol: U(new THREE.Color()), uLampI: U(0), uLampRange: U(3.5),
      },
    });
    this.terrain = new THREE.Mesh(geo, this.terrainMat);
    this.terrain.matrixAutoUpdate = false;
    this.scene.add(this.terrain);
    // hole backstop: the decimated scan has small tears; a copy sunk a little below the surface fills them
    // with ground of the same texture instead of letting the sky show through
    this.backstop = new THREE.Mesh(geo, this.terrainMat);
    this.backstop.position.y = -0.45;
    this.backstop.updateMatrix();
    this.backstop.matrixAutoUpdate = false;
    this.scene.add(this.backstop);

    this.buildSky();
    this.buildDust();
    mesh.material.dispose();
    return this;
  }

  setupShadow(geo) {
    const size = this.tier.shadowSize;
    const depth = new THREE.DepthTexture(size, size);
    depth.type = THREE.UnsignedIntType;
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.shadowRT = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, depthTexture: depth });
    this.shadowCam = new THREE.OrthographicCamera();
    this.shadowScene = new THREE.Scene();
    this.shadowScene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false })));
    this.shadowMatrix = new THREE.Matrix4();
  }

  renderShadow() {
    const b = this.bounds;
    const c = this.shadowCam;
    const R = b.radius * 1.02;
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 0.1; c.far = R * 4;
    c.position.copy(b.center).addScaledVector(this.sunLightDir, R * 2);
    c.up.set(0, 1, 0);
    c.lookAt(b.center);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.r.setRenderTarget(this.shadowRT);
    this.r.clear(true, true, false);
    this.r.render(this.shadowScene, c);
    this.r.setRenderTarget(null);
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.shadowMatrix.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    this.shadowDirty = false;
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(900, 48, 24);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: S.SKY_VERT, fragmentShader: S.SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: {
        ...this.fog,
        uSunDir: U(this.sunDiscDir), uSunColor: this.sunColor,
        uZenith: U(new THREE.Color()), uHorizon: U(new THREE.Color()), uGlow: U(new THREE.Color()),
        uDip: U(0), uSpan: U(0.3), uGlowI: U(1), uGlowFall: U(5), uSunSize: U(0.01), uSunI: U(30), uExposure: U(1), uTime: U(0),
        uCloudOn: U(1), uCover: U(0.5), uSoft: U(0.2), uScale: U(1), uSpeed: U(0.01), uCloudOpacity: U(0.8),
        uLit: U(1), uRim: U(2), uShade: U(new THREE.Color()),
        uSeaOn: U(1), uSeaLevel: U(0), uSeaColor: U(new THREE.Color()), uSeaScale: U(1), uSeaWaves: U(0.3), uSeaSpeed: U(1),
        uSeaGlint: U(40), uSeaSharp: U(800), uSeaSparkle: U(1), uSeaHaze: U(0.01),
        uBank: U(0.5), uBankH: U(0.03), uBankColor: U(new THREE.Color()), uSeaTime: U(0), uMoon: U(0),
      },
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    this.cardGroup = new THREE.Group();
    this.cardGroup.renderOrder = -5;
    this.scene.add(this.cardGroup);
  }

  // az/el in degrees relative to the Blender camera's heading
  dirFromAzEl(az, el, out = new THREE.Vector3()) {
    const ca = Math.cos(az * DEG), sa = Math.sin(az * DEG), ce = Math.cos(el * DEG), se = Math.sin(el * DEG);
    return out.copy(this.baseFwd).multiplyScalar(ca * ce).addScaledVector(this.baseRight, sa * ce).add(new THREE.Vector3(0, se, 0)).normalize();
  }
  azElFromDir(d) {
    const el = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) / DEG;
    const az = Math.atan2(d.dot(this.baseRight), d.dot(this.baseFwd)) / DEG;
    return { az, el };
  }

  /* ───── PNG cloud cards ───── */
  async loadCloudManifest(cfg) {
    try {
      const res = await fetch('assets/clouds/clouds.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const json = await res.json();
      for (const c of json.cards || []) await this.addCard({ ...c, url: 'assets/clouds/' + c.file }, cfg);
    } catch (e) { /* no manifest: procedural clouds only */ }
  }

  addCard(spec, cfg) {
    return new Promise((resolve) => {
      new THREE.TextureLoader().load(spec.url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const aspect = tex.image.height / tex.image.width;
        const card = {
          file: spec.file || 'dropped.png', az: spec.az ?? 0, el: spec.el ?? 6, size: spec.size ?? 30,
          rotation: spec.rotation ?? 0, opacity: spec.opacity ?? 1, flip: !!spec.flip, aspect,
        };
        const m = new THREE.ShaderMaterial({
          // drawn at the far plane with depth test on, so terrain always occludes them
          vertexShader: S.CARD_VERT, fragmentShader: S.CARD_FRAG, transparent: true, depthWrite: false, depthTest: true,
          uniforms: {
            ...this.fog, map: U(tex), uSunDir: U(this.sunDiscDir), uSunColor: this.sunColor,
            uShade: U(new THREE.Color()), uOpacity: U(1), uBright: U(1), uRim: U(1.5), uHaze: U(0.4), uDip: U(0),
          },
        });
        card.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
        card.mesh.frustumCulled = false;
        card.mesh.renderOrder = -5;
        this.cardGroup.add(card.mesh);
        this.cards.push(card);
        this.placeCard(card);
        resolve(card);
      }, undefined, () => resolve(null));
    });
  }

  placeCard(card) {
    const d = this.dirFromAzEl(card.az, card.el);
    const pos = d.clone().multiplyScalar(CLOUD_DIST);
    const w = 2 * CLOUD_DIST * Math.tan(card.size * DEG / 2);
    card.mesh.position.copy(pos);
    card.mesh.scale.set(w * (card.flip ? -1 : 1), w * card.aspect, 1);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), pos, new THREE.Vector3(0, 1, 0));
    card.mesh.quaternion.setFromRotationMatrix(m);
    card.mesh.rotateZ(card.rotation * DEG);
  }

  removeCard(card) {
    this.cardGroup.remove(card.mesh);
    card.mesh.material.uniforms.map.value.dispose();
    card.mesh.material.dispose();
    this.cards = this.cards.filter((c) => c !== card);
  }

  /* ───── floating dust (rendered after grading, depth-tested, sized by the lens' CoC) ───── */
  /* ───── night: fireflies, house lights, distant village lights, stars ───── */
  glowPoints(pos, seed, size, mode) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: S.GLOW_VERT, fragmentShader: S.GLOW_FRAG, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: U(0), uMode: U(mode), uSize: U(1), uDpr: U(1), uAmount: U(0),
        uFocal: U(50), uApertureD: U(17), uFocus: U(20000), uPxPerMm: U(50), uMaxCoc: U(20), uCocBoost: U(1),
        uNear: U(0.1), uFar: U(1500), tDepth: U(null), uInvRes: U(new THREE.Vector2()), uManual: U(1),
        uColor: U(new THREE.Color()), uGlow: U(1),
      },
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.glowScene.add(pts);
    return pts;
  }

  /** Scatter the night lights over the scan, around the view from the Blender camera. */
  buildNight(target) {
    const R = rng(1977);
    const P = this.terrain.geometry.attributes.position;
    const cam = this.startPos, fwd = this.baseFwd;
    const v = new THREE.Vector3(), dxz = new THREE.Vector2(), f2 = new THREE.Vector2(fwd.x, fwd.z).normalize();
    const near = [], far = [];
    for (let i = 0; i < P.count; i += 3) {
      v.fromBufferAttribute(P, i);
      dxz.set(v.x - cam.x, v.z - cam.z);
      const d = dxz.length(), c = dxz.dot(f2) / Math.max(d, 1e-3);
      if (d > 3 && d < 48 && c > Math.cos(42 * DEG)) near.push(i);
      else if (d > 70 && d < 280 && c > Math.cos(32 * DEG)) far.push(i);
    }
    const take = (arr, n, fn) => {
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4), size = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        v.fromBufferAttribute(P, arr[Math.floor(R() * arr.length)] ?? 0);
        fn(v, k);
        pos.set([v.x, v.y, v.z], k * 3);
        seed.set([R(), R(), 0.45 + 0.55 * R(), R()], k * 4);
      }
      return { pos, seed, size };
    };
    // fireflies hover 0.3–2.5 m above the grass between the camera and the fortress
    const ff = take(near, 400, (p) => { p.y += 0.3 + R() * 2.2; });
    ff.size.fill(0.05);
    this.fireflies = this.glowPoints(ff.pos, ff.seed, ff.size, 0);
    // distant lights on the far hills: farms and a village
    const vl = take(far, 70, (p) => { p.y += 0.5; });
    for (let k = 0; k < 70; k++) vl.size[k] = 0.12 + R() * 0.22;
    this.village = this.glowPoints(vl.pos, vl.seed, vl.size, 1);

    // house lights on the fortress, placed by raycasting points of the start view
    const ref = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 1500);
    ref.filmGauge = 36; ref.setFocalLength(50);
    ref.position.copy(this.startPos); ref.quaternion.copy(this.startQuat); ref.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const lp = new Float32Array(LAMP_UV.length * 3), ls = new Float32Array(LAMP_UV.length * 4), lz = new Float32Array(LAMP_UV.length);
    LAMP_UV.forEach(([x, y], k) => {
      ray.setFromCamera(new THREE.Vector2(x / 1280 * 2 - 1, 1 - y / 720 * 2), ref);
      const hit = ray.intersectObject(this.terrain, false)[0];
      const p = hit ? hit.point.clone().addScaledVector(ray.ray.direction, -0.45).add(new THREE.Vector3(0, 0.25, 0))
                    : (target || this.startPos).clone();
      if (k < 8) this.lampPos[k].copy(p);
      lp.set([p.x, p.y, p.z], k * 3);
      ls.set([R(), R(), 0.8 + 0.2 * R(), R()], k * 4);
      lz[k] = 0.16;
    });
    this.lamps = this.glowPoints(lp, ls, lz, 1);

    // stars: a camera-centred shell, mostly faint, a few bright
    const n = 1600, sp = new Float32Array(n * 3), ss = new Float32Array(n * 4), sz = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const y = -0.05 + R() * 1.05, a = R() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
      sp.set([Math.cos(a) * r * 800, y * 800, Math.sin(a) * r * 800], k * 3);
      ss.set([R(), R(), 0.08 + Math.pow(R(), 7) * 1.6, R()], k * 4);
      sz[k] = 0;
    }
    this.stars = this.glowPoints(sp, ss, sz, 2);
  }

  /** Per-frame uniforms for the glow points (lens + depth come from the post chain). */
  updateGlow(cfg, post, dpr, time) {
    if (!this.fireflies) return false;
    const nt = cfg.night;
    const pc = post.cocUniforms[0];
    const set = (pts, amount, color, glow, size = 1) => {
      pts.visible = amount > 0.002;
      const u = pts.material.uniforms;
      for (const k of ['uFocal', 'uApertureD', 'uFocus', 'uPxPerMm', 'uMaxCoc', 'uCocBoost', 'uNear', 'uFar']) u[k].value = pc[k].value;
      u.uMaxCoc.value = pc.uMaxCoc.value * 1.4;
      u.uTime.value = time; u.uDpr.value = dpr; u.uSize.value = size; u.uAmount.value = amount;
      u.uColor.value.set(color); u.uGlow.value = glow;
    };
    set(this.fireflies, nt.fireflies, nt.fireflyColor, nt.fireflyGlow, nt.fireflySize);
    this.fireflies.geometry.setDrawRange(0, Math.min(400, Math.round(nt.fireflyCount * (/low|min/.test(this.tier.name) ? 0.5 : 1))));
    set(this.lamps, nt.lamps, nt.lampColor, nt.lampGlow);
    set(this.village, nt.lamps, nt.lampColor, nt.villageGlow);
    set(this.stars, nt.stars * (1 - cfg.clouds.opacity * cfg.clouds.cover * 0.6), '#dfe8ff', nt.starGlow);
    this.glowScene.visible = this.glowScene.children.some((o) => o.visible);
    return this.glowScene.visible;
  }

  buildDust() {
    const n = 600;
    const geo = new THREE.BufferGeometry();
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.dustMat = new THREE.ShaderMaterial({
      vertexShader: S.DUST_VERT, fragmentShader: S.DUST_FRAG, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: U(0), uBox: U(new THREE.Vector3(26, 10, 26)), uSunDir: U(this.sunDiscDir), uSize: U(1), uDpr: U(1),
        uFocal: U(50), uApertureD: U(17), uFocus: U(20000), uPxPerMm: U(50), uMaxCoc: U(20), uCocBoost: U(1),
        uNear: U(0.1), uFar: U(1500), tDepth: U(null), uInvRes: U(new THREE.Vector2()), uColor: U(new THREE.Color('#ffd49a')), uStrength: U(0.7),
      },
    });
    this.dust = new THREE.Points(geo, this.dustMat);
    this.dust.frustumCulled = false;
    this.dustScene.add(this.dust);
  }

  /* ───── per-frame uniform sync ───── */
  update(cfg, camera, time, skyTime = time) {
    const sun = cfg.sun, sky = cfg.sky, cl = cfg.clouds, li = cfg.light, fog = cfg.fog;
    const prevLight = this.sunLightDir.clone();
    this.dirFromAzEl(sun.lightAz, sun.lightEl, this.sunLightDir);
    this.dirFromAzEl(sun.discAz, sun.discEl, this.sunDiscDir);
    if (prevLight.distanceToSquared(this.sunLightDir) > 1e-10) this.shadowDirty = true;
    this.sunColor.value.set(sun.color);

    const f = this.fog;
    f.uFogColor.value.set(fog.color); f.uFogSunColor.value.set(fog.sunColor);
    f.uFogSun.value = fog.sunScatter; f.uFogG.value = fog.anisotropy;

    const t = this.terrainMat.uniforms;
    t.uSunIntensity.value = sun.intensity;
    t.uSkyAmb.value.set(li.sky); t.uGroundAmb.value.set(li.ground);
    t.uAmbient.value = li.ambient; t.uWrap.value = li.wrap; t.uAlbedo.value = li.albedo; t.uAlbedoSat.value = li.albedoSaturation;
    t.uShadowSoft.value = li.shadowSoftness; t.uShadowStrength.value = li.shadowStrength;
    t.uFogDensity.value = fog.density; t.uFogFalloff.value = fog.heightFalloff; t.uFogBase.value = fog.base;
    const nt = cfg.night;
    t.uLampCol.value.set(nt.lampColor); t.uLampI.value = nt.lamps * nt.lampLight * 2.5; t.uLampRange.value = nt.lampRange;

    const s = this.skyMat.uniforms;
    s.uZenith.value.set(sky.zenith); s.uHorizon.value.set(sky.horizon); s.uGlow.value.set(sky.glow);
    s.uDip.value = sky.horizonDip * DEG; s.uSpan.value = Math.max(1, sky.span) * DEG; s.uGlowI.value = sky.glowIntensity; s.uGlowFall.value = sky.glowFalloff;
    s.uSunSize.value = sun.discSize * DEG; s.uSunI.value = sun.discIntensity; s.uExposure.value = sky.exposure;
    s.uTime.value = skyTime; s.uSeaTime.value = time; s.uMoon.value = cfg.night.moon;
    s.uCloudOn.value = cl.procedural ? 1 : 0; s.uCover.value = cl.cover; s.uSoft.value = cl.softness; s.uScale.value = cl.scale;
    s.uSpeed.value = cl.speed; s.uCloudOpacity.value = cl.opacity; s.uLit.value = cl.lit; s.uRim.value = cl.rim; s.uShade.value.set(cl.shade);
    const sea = cfg.sea;
    s.uSeaOn.value = sea.enabled ? 1 : 0; s.uSeaLevel.value = sea.level * DEG; s.uSeaColor.value.set(sea.color);
    s.uSeaScale.value = sea.scale; s.uSeaWaves.value = sea.waves; s.uSeaSpeed.value = sea.speed;
    s.uSeaGlint.value = sea.glint; s.uSeaSharp.value = sea.sharpness; s.uSeaSparkle.value = sea.sparkle; s.uSeaHaze.value = sea.haze;
    s.uBank.value = sea.fogBank; s.uBankH.value = Math.max(0.1, sea.bankHeight) * DEG; s.uBankColor.value.set(sea.bankColor);

    for (const c of this.cards) {
      const u = c.mesh.material.uniforms;
      u.uShade.value.set(cl.shade); u.uOpacity.value = cl.cardOpacity * c.opacity; u.uBright.value = cl.cardBrightness;
      u.uRim.value = cl.cardRim; u.uHaze.value = cl.cardHaze; u.uDip.value = sky.horizonDip * DEG;
    }

    this.sky.position.copy(camera.position);
    this.cardGroup.position.copy(camera.position);
  }
}
