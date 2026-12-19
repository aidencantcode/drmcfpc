// Home: the club's camera, facing you, lit like a noir still. Its lens reflects the viewfinder.
// Zoom (wheel / pinch) pulls focus from the body onto the reflection; zoom through it (or click the lens)
// and the shutter opens into the viewfinder.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DEFAULTS, deepClone, deepMerge } from './config.js';
import { finalUniformsFor } from './post.js';
import { Spring } from './spring.js';
import * as S from './shaders.js';

const DEG = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const U = (v) => ({ value: v });

// lens front element in the body mesh's local space (measured from the scan of the model)
const LENS_LOCAL = new THREE.Vector3(0, -0.0812, 0.031);
const LENS_R = 0.0262;
const VIRTUAL_DEPTH = 0.35;   // metres behind the glass where the reflected image "lives" (what focus has to reach)

// Look: golden noir. Not black and white, but close to it, with warm highlights that bloom and halate.
const HOME_LOOK = {
  paint: { enabled: false },
  rays: { enabled: true, allDepth: true, strength: 0.42, density: 0.94, decay: 0.962, threshold: 0.8, radius: 1.35, color: '#ffc98c' },
  dof: { enabled: true, maxBlur: 30, sharpBias: 0.6, boost: 1.0 },
  bloom: { strength: 0.1, radius: 0.85 },
  halation: { strength: 0.85, threshold: 0.7, radius: 0.75, color: '#ff4a12', edge: 1.0 },
  film: {
    exposure: 1.0, temperature: 0.2, todShift: 0, todSplit: 1, tint: 0.02, contrast: 1.16, saturation: 0.62, crosstalk: 0.3,
    toe: 0.2, shoulder: 0.88, blackLift: 0.018, shadowTint: '#0f1a1b', highlightTint: '#ffb35c', split: 0.5, fade: 0.0, bw: false,
  },
  lensfx: { grain: 0.46, grainSize: 1.0, grainColor: 0.2, grainFps: 24, vignette: 0.9, optical: 1.0, aberration: 0.45, weave: 0.35, flicker: 0.03 },
  dust: { enabled: true, count: 320, strength: 1.1, size: 1.0 },
  perf: { view: 'final' },
};

const LENS_VERT = /* glsl */`
  varying vec3 vLocal;
  varying float vViewZ;
  void main() {
    vLocal = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewZ = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
// second pass over the glass, after everything else: no colour, only depth, set to where the reflected image
// "lives". Depth of field then blurs the reflection until focus is pulled into the lens.
const LENS_DEPTH_FRAG = /* glsl */`
  uniform float uVirtual;
  uniform float uNear;
  uniform float uFar;
  varying vec3 vLocal;
  varying float vViewZ;
  void main() {
    float zv = vViewZ + uVirtual;
    float ndc = (uFar + uNear) / (uFar - uNear) - 2.0 * uFar * uNear / ((uFar - uNear) * zv);
    gl_FragDepth = clamp(ndc * 0.5 + 0.5, 0.0, 0.99999);
    gl_FragColor = vec4(0.0);
  }
`;
const LENS_FRAG = /* glsl */`
  uniform sampler2D tReflect;
  uniform float uHas;
  uniform float uAspect;
  uniform vec3 uCamLocal;
  uniform vec3 uKeyLocal;
  uniform vec3 uKeyColor;
  uniform float uR;
  uniform float uTime;
  uniform float uGain;
  uniform float uGlow;
  uniform vec2 uTexel;
  uniform float uVirtual;
  uniform float uNear;
  uniform float uFar;
  varying vec3 vLocal;
  varying float vViewZ;

  void main() {
    vec2 p = vLocal.xy / uR;
    float r = length(p);
    vec3 n = normalize(vec3(p * 0.5, 1.0));                 // domed front element
    vec3 v = normalize(vLocal - uCamLocal);                 // view ray, lens space
    vec3 rf = reflect(v, n);
    float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0);

    // the viewfinder, reflected: squeezed toward the rim like a convex mirror, shifting with the view
    // the whole frame spans the glass (width across the diameter), like a small convex mirror
    vec2 q = p * (0.86 + 0.14 * r * r) + v.xy * 0.12;
    vec2 uvR = vec2(0.5 + q.x * 0.5 * 0.9, 0.5 + q.y * 0.5 * 0.9 * uAspect);
    float inFrame = smoothstep(0.0, 0.06, uvR.y) * smoothstep(1.0, 0.94, uvR.y);
    // crisp: a small unsharp mask, then undo the home grade's desaturation so the frame reads clean and alive
    vec2 uv = clamp(uvR, 0.002, 0.998);
    vec3 c0 = texture2D(tReflect, uv).rgb;
    vec3 blur = (texture2D(tReflect, uv + vec2(uTexel.x, 0.0)).rgb + texture2D(tReflect, uv - vec2(uTexel.x, 0.0)).rgb
               + texture2D(tReflect, uv + vec2(0.0, uTexel.y)).rgb + texture2D(tReflect, uv - vec2(0.0, uTexel.y)).rgb) * 0.25;
    vec3 sharp = clamp(c0 + (c0 - blur) * 0.9, 0.0, 1.0);
    vec3 lin = pow(sharp, vec3(2.2));
    float luma = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    lin = max(mix(vec3(luma), lin, 1.2), 0.0);
    lin = mix(lin, lin * lin * (3.0 - 2.0 * lin), 0.35);           // a touch more contrast
    // glow: the bright parts (sun, sea glint, sky) push past white so bloom and halation catch them
    vec3 refl = (lin * uGain + pow(max(lin - 0.45, 0.0), vec3(1.6)) * uGlow) * inFrame;
    vec3 fallback = mix(vec3(0.05, 0.035, 0.02), vec3(0.6, 0.38, 0.18), smoothstep(-0.2, 0.4, q.y)) * smoothstep(0.9, -0.2, q.y);
    refl = mix(fallback, refl, uHas);
    float rim = smoothstep(1.0, 0.7, r);

    // dark glass, the inner elements' rings and the multi-coating's green / violet sheen
    float rings = smoothstep(0.014, 0.0, abs(r - 0.56)) * 0.6 + smoothstep(0.01, 0.0, abs(r - 0.84)) + smoothstep(0.02, 0.0, abs(r - 0.3)) * 0.4;
    vec3 col = vec3(0.004, 0.0045, 0.005) + rings * vec3(0.03, 0.036, 0.032);
    float ang = atan(p.y, p.x);
    vec3 coat = mix(vec3(0.2, 0.9, 0.45), vec3(0.75, 0.3, 1.0), 0.5 + 0.5 * sin(r * 7.0 + ang * 1.0 + v.x * 6.0));
    col += coat * (0.012 + 0.05 * fres) * smoothstep(0.25, 0.95, r);
    col += refl * (0.62 + 0.38 * fres) * rim;

    // the window with the blinds, mirrored in the glass
    float kd = dot(rf, uKeyLocal);
    vec2 kp = rf.xy - uKeyLocal.xy;
    float slats = smoothstep(0.35, 0.5, fract((kp.y * 0.8 + kp.x * 0.25) * 34.0));
    col += uKeyColor * smoothstep(0.93, 0.985, kd) * slats * 3.5;
    col += uKeyColor * pow(max(kd, 0.0), 300.0) * 6.0;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Home {
  constructor(shared) {
    this.shared = shared;
    this.r = shared.renderer;
    this.post = shared.post;
    this.cfg = deepMerge(deepClone(DEFAULTS), deepClone(HOME_LOOK));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 12);
    this.camera.filmGauge = 36;
    this.dustScene = new THREE.Scene();
    this.time = 0;
    this.active = false;
    this.ready = false;
    this.z = new Spring(0, { tension: 60, friction: 20, mass: 1 }, 1e-4);      // 0 = whole camera, 1 = into the lens
    this.par = { x: new Spring(0, { tension: 40, friction: 16, mass: 1 }), y: new Spring(0, { tension: 40, friction: 16, mass: 1 }) };
    this.onEnter = null;
    this.raycaster = new THREE.Raycaster();
    this.tmp = new THREE.Vector3();
  }

  async load(url, onProgress) {
    const gltf = await new GLTFLoader().loadAsync(url, (e) => { if (e.total) onProgress?.(e.loaded / e.total); });
    const model = gltf.scene;
    let body = null;
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (!body || (/Body/.test(o.name) && !/Body/.test(body.name))) body = o;
      const m = o.material;
      // the scan ships as one alpha-blended material: draw it opaque (cut-out) so it sorts and casts shadows correctly
      m.transparent = false; m.alphaTest = 0.5; m.depthWrite = true; m.envMapIntensity = 0.9;
      o.castShadow = true; o.receiveShadow = true;
    });
    this.body = body;
    model.updateMatrixWorld(true);

    // turn the model so its lens looks straight down +Z (at the viewer)
    const lensW = LENS_LOCAL.clone().applyMatrix4(body.matrixWorld);
    const axisW = new THREE.Vector3(0, -1, 0).transformDirection(body.matrixWorld);
    const yaw = Math.atan2(axisW.x, axisW.z);
    const holder = new THREE.Group();
    holder.add(model);
    model.rotation.y = -yaw;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -box.min.y, -c.z);
    model.updateMatrixWorld(true);
    this.size = box.getSize(new THREE.Vector3());

    // lens glass
    this.lensMat = new THREE.ShaderMaterial({
      vertexShader: LENS_VERT, fragmentShader: LENS_FRAG,
      uniforms: {
        tReflect: U(null), uHas: U(0), uAspect: U(16 / 9), uCamLocal: U(new THREE.Vector3()), uKeyLocal: U(new THREE.Vector3(0, 0, 1)),
        uKeyColor: U(new THREE.Color('#ffc78a')), uR: U(LENS_R), uTime: U(0), uGain: U(1.6), uGlow: U(2.5), uTexel: U(new THREE.Vector2(1 / 1280, 1 / 720)), uVirtual: U(VIRTUAL_DEPTH), uNear: U(0.01), uFar: U(12),
      },
    });
    const lensGeo = new THREE.CircleGeometry(LENS_R, 72);
    this.lens = new THREE.Mesh(lensGeo, this.lensMat);
    this.lens.position.copy(LENS_LOCAL);
    this.lens.rotation.x = Math.PI / 2;
    this.lens.renderOrder = 1;
    body.add(this.lens);

    this.rig = new THREE.Group();
    this.rig.add(holder);
    this.scene.add(this.rig);
    // reflection in the glossy table: the same meshes, mirrored (no extra memory, no extra render pass)
    const mirror = holder.clone();
    mirror.scale.y = -1;
    this.mirrorHolder = mirror;
    this.rig.add(mirror);
    // the depth-only pass is added after cloning: the mirrored camera under the table doesn't need it
    const lu = this.lensMat.uniforms;
    this.lensDepth = new THREE.Mesh(lensGeo, new THREE.ShaderMaterial({
      vertexShader: LENS_VERT, fragmentShader: LENS_DEPTH_FRAG,
      uniforms: { uVirtual: lu.uVirtual, uNear: lu.uNear, uFar: lu.uFar },
      transparent: true, colorWrite: false, depthWrite: true, depthTest: true, depthFunc: THREE.AlwaysDepth,
    }));
    this.lensDepth.renderOrder = 10;     // transparent queue, after the glossy table
    this.lens.add(this.lensDepth);
    this.rig.rotation.y = -20 * DEG;
    this.rig.updateMatrixWorld(true);
    this.lensWorld = new THREE.Vector3();
    this.lensCentre = new THREE.Vector3();

    this.buildSet();
    this.buildDust();
    this.ready = true;
    return this;
  }

  buildSet() {
    const s = this.scene;
    // venetian blinds: the key light projects this through its "window"
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    g.save(); g.translate(128, 128); g.rotate(-0.16); g.translate(-160, -160);
    for (let i = 0; i < 27; i++) {
      const grd = g.createLinearGradient(0, i * 12, 0, i * 12 + 8);
      grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.25, '#fff'); grd.addColorStop(0.75, '#fff'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, i * 12, 320, 8);
    }
    g.restore();
    g.fillStyle = '#000'; g.fillRect(118, 0, 7, 256);    // window mullion
    this.blinds = new THREE.CanvasTexture(cv);
    this.blinds.colorSpace = THREE.SRGBColorSpace;

    const key = this.key = new THREE.SpotLight('#ffc27a', 9, 6, 0.36, 0.55, 2);
    key.position.set(-0.95, 1.05, 1.05);
    key.target.position.set(0.05, 0.05, -0.05);
    key.map = this.blinds;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.4; key.shadow.camera.far = 3.5;
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.004;
    s.add(key, key.target);

    const rim = this.rim = new THREE.SpotLight('#ffd7a3', 5, 5, 0.5, 0.8, 2);
    rim.position.set(0.75, 0.55, -0.85);
    rim.target.position.set(0, 0.05, 0);
    s.add(rim, rim.target);
    s.add(new THREE.HemisphereLight('#2b2620', '#050403', 0.12));

    // dim studio for reflections in the chrome: one warm softbox where the key is, a thin strip on the right
    const pm = new THREE.PMREMGenerator(this.r);
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(5, 24, 12), new THREE.MeshBasicMaterial({ color: '#070605', side: THREE.BackSide })));
    const panel = (w, h, c, i, pos) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.copy(pos); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(1.6, 1.2, '#ffc27a', 6, new THREE.Vector3(-2.2, 2.2, 2.4));
    panel(0.25, 2.4, '#ffe2bf', 3, new THREE.Vector3(2.6, 1.0, -1.6));
    panel(3.0, 0.5, '#2a2a30', 1, new THREE.Vector3(0, 3.5, 0));
    this.envRT = pm.fromScene(env, 0.035);
    s.environment = this.envRT.texture;
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    pm.dispose();

    // backdrop wall and glossy table
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.96, metalness: 0 }));
    wall.position.set(0, 1.1, -0.7);
    wall.receiveShadow = true;
    s.add(wall);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshStandardMaterial({
      color: '#100d0a', roughness: 0.32, metalness: 0.0, transparent: true, opacity: 0.86, envMapIntensity: 0.6,
    }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0.6);
    floor.receiveShadow = true;
    floor.renderOrder = 2;
    s.add(floor);
  }

  buildDust() {
    const n = 400;
    const geo = new THREE.BufferGeometry();
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.dustMat = new THREE.ShaderMaterial({
      vertexShader: S.DUST_VERT, fragmentShader: S.DUST_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: U(0), uBox: U(new THREE.Vector3(1.1, 0.8, 1.1)), uSunDir: U(new THREE.Vector3()), uSize: U(1), uDpr: U(1),
        uFocal: U(50), uApertureD: U(17), uFocus: U(20000), uPxPerMm: U(50), uMaxCoc: U(20), uCocBoost: U(1),
        uNear: U(0.01), uFar: U(12), tDepth: U(null), uInvRes: U(new THREE.Vector2()), uColor: U(new THREE.Color('#ffcf98')), uStrength: U(1),
      },
    });
    this.dust = new THREE.Points(geo, this.dustMat);
    this.dust.frustumCulled = false;
    this.dustScene.add(this.dust);
  }

  /** A finished viewfinder frame for the lens to reflect. */
  setReflection(tex, aspect) {
    this.lensMat.uniforms.tReflect.value = tex;
    this.lensMat.uniforms.uHas.value = 1;
    this.lensMat.uniforms.uAspect.value = aspect;
    if (tex.image?.width) this.lensMat.uniforms.uTexel.value.set(1.2 / tex.image.width, 1.2 / tex.image.height);
  }

  enter() { this.active = true; this.resize(); }
  leave() { this.active = false; }
  resize() {
    this.pr = this.shared.resize();
    this.camera.aspect = innerWidth / innerHeight;
  }

  /* ───── input (bound by the site, which routes pointer events here while home is active) ───── */
  zoomBy(d) { this.z.set(clamp(this.z.target + d, 0, 1.12)); if (this.z.target > 1.04) this.trigger(); }
  setParallax(nx, ny) { this.par.x.set(nx); this.par.y.set(ny); }
  hitLens(x, y) {
    if (!this.ready) return false;
    this.raycaster.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
    return this.raycaster.intersectObject(this.lens, false).length > 0;
  }
  trigger() {
    if (this.entering) return;
    this.entering = true;
    this.z.config = { tension: 34, friction: 14, mass: 1 };
    this.z.set(1.45);
    this.onEnter?.();
  }
  /** Coming back from the viewfinder: start inside the lens and pull out. */
  pullBack() {
    this.entering = false;
    this.z.config = { tension: 26, friction: 14, mass: 1 };
    this.z.jump(1.25);
    this.z.set(0);
  }

  /* ───── frame ───── */
  update(dt) {
    this.time += dt;
    this.z.update(dt); this.par.x.update(dt); this.par.y.update(dt);
    const z = Math.max(0, this.z.value);
    const zz = smooth(0, 1, Math.min(z, 1));
    const asp = this.camera.aspect;

    // a slow breath in the rig, and the parallax fading out as we close in on the lens
    const k = 1 - zz;
    this.rig.rotation.y = (-20 + 20 * zz + this.par.x.value * 7 * k + Math.sin(this.time * 0.21) * 1.2 * k) * DEG;
    this.rig.updateMatrixWorld(true);
    this.lens.getWorldPosition(this.lensWorld);
    const lensDir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.lens.getWorldQuaternion(new THREE.Quaternion()));

    // framing: the whole camera (pulled back on portrait screens) → the lens filling the frame → through it
    // portrait: a wider lens at the same distance, and the camera lifted into the upper half, above the copy
    const port = asp < 1 ? clamp((1 - asp) / 0.45, 0, 1) : 0;
    const fit = 0.62 * (1 - 0.14 * port);
    // at z = 1 the glass just over-fills the frame's height, so the reflection is seen at ~1:1 texels
    const dist = z <= 1 ? mix(fit, 0.1, Math.pow(zz, 0.8)) : mix(0.1, 0.012, smooth(1, 1.4, z));
    const centre = new THREE.Vector3(0, this.size.y * 0.52, 0).lerp(this.lensWorld, smooth(0.05, 0.8, z));
    const el = (7 - this.par.y.value * 4) * k * DEG;
    const az = (8 * k) * DEG;
    const dir = lensDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), az);
    dir.y += Math.sin(el); dir.normalize();
    this.camera.position.copy(centre).addScaledVector(dir, dist);
    this.camera.lookAt(centre);
    this.camera.near = 0.004; this.camera.far = 12;
    const focal = mix(mix(50, 35, port), 60, zz);
    this.camera.setFocalLength(focal);
    // portrait: shift the frame like a tilt-shift lens (no tilt, so the table reflection stays subtle)
    const shift = 0.2 * port * k;
    if (shift > 0.001) this.camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * shift, innerWidth, innerHeight);
    else if (this.camera.view) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);

    // focus: on the body, then pulled onto the reflection inside the lens
    const toLens = this.camera.position.distanceTo(this.lensWorld);
    this.focusM = toLens + mix(0.045, VIRTUAL_DEPTH * 0.98, smooth(0.3, 0.85, z));
    this.N = mix(11, 4.0, smooth(0.15, 0.9, z));
    this.focal = focal;

    // lens shader: camera and key light in the glass's own frame
    const inv = new THREE.Matrix4().copy(this.lens.matrixWorld).invert();
    const u = this.lensMat.uniforms;
    u.uCamLocal.value.copy(this.camera.position).applyMatrix4(inv);
    u.uKeyLocal.value.copy(this.key.position).sub(this.lensWorld).normalize().transformDirection(inv);
    u.uGain.value = mix(0.5, 1.15, smooth(0.2, 0.9, z));
    u.uGlow.value = mix(1.6, 4.0, smooth(0.2, 0.9, z));
    // the beams thin out as we look into the glass, so they don't fog the reflection
    this.cfg.rays.strength = HOME_LOOK.rays.strength * (1 - 0.85 * smooth(0.15, 0.75, z));
    const look = smooth(0.2, 0.9, z);
    this.cfg.halation.threshold = mix(HOME_LOOK.halation.threshold, 0.86, look);
    this.cfg.halation.strength = mix(HOME_LOOK.halation.strength, 0.5, look);
    this.cfg.film.saturation = mix(HOME_LOOK.film.saturation, 0.85, look);
    this.cfg.film.temperature = mix(HOME_LOOK.film.temperature, 0.04, look);
    this.cfg.film.split = mix(HOME_LOOK.film.split, 0.2, look);
    u.uTime.value = this.time; u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;

    // light breathing very slightly, like a tungsten lamp
    this.key.intensity = 9 * (1 + Math.sin(this.time * 7.3) * 0.006 + Math.sin(this.time * 1.7) * 0.01);
    return z;
  }

  screenOfLens() {
    const p = this.lensWorld.clone().project(this.camera);
    const edge = this.lensWorld.clone().add(new THREE.Vector3(LENS_R, 0, 0).applyQuaternion(this.camera.quaternion)).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight, r: Math.abs(edge.x - p.x) * 0.5 * innerWidth };
  }

  render(target = null) {
    const post = this.post, cfg = this.cfg;
    const size = Math.sqrt(post.w * post.h);
    const lens = { focal: this.focal, N: this.N, focusM: this.focusM, gauge: 36, maxCoc: cfg.dof.maxBlur * size / 1200, boost: cfg.dof.boost };
    post.setLens(lens, this.camera.near, this.camera.far);
    const kp = this.key.position.clone().project(this.camera);
    const sunUv = new THREE.Vector2(kp.x * 0.5 + 0.5, kp.y * 0.5 + 0.5);
    post.glowScene = null;
    post.renderHeavy(this.scene, this.camera, cfg, sunUv, 1, this.time);
    post.renderFinal(cfg, finalUniformsFor(cfg, post, {
      time: this.time, lens, aspect: this.camera.aspect, raysVis: 1, evStops: 0, iso: 400, formatGrain: 1,
    }), target);

    // dust drifting through the beam
    if (cfg.dust.enabled) {
      const u = this.dustMat.uniforms;
      const pc = post.cocUniforms[0];
      for (const k of ['uFocal', 'uApertureD', 'uFocus', 'uPxPerMm', 'uMaxCoc', 'uCocBoost', 'uNear', 'uFar']) u[k].value = pc[k].value;
      u.uTime.value = this.time; u.uDpr.value = this.pr || 1; u.uSize.value = cfg.dust.size * 0.7;
      u.tDepth.value = post.depthTex; u.uInvRes.value.set(1 / post.w, 1 / post.h);
      u.uSunDir.value.copy(this.key.position).sub(this.camera.position).normalize();
      u.uStrength.value = cfg.dust.strength * (1 - smooth(0.6, 1, this.z.value));
      this.dust.geometry.setDrawRange(0, cfg.dust.count);
      this.r.setRenderTarget(target);
      this.r.render(this.dustScene, this.camera);
    }
  }
}
