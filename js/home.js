// Home: the club's camera, facing you, lit like a noir still. Its lens reflects the viewfinder.
// Zoom (wheel / pinch) pulls focus from the body onto the reflection; zoom through it (or click the lens)
// and the shutter opens into the viewfinder.
import * as THREE from '../assets/vendor/three-0.170.0/three.module.min.js';
import { GLTFLoader } from '../assets/vendor/three-0.170.0/GLTFLoader.js';
import { DEFAULTS, deepClone, deepMerge } from './config.js';
import { finalUniformsFor } from './post.js';
import { Spring } from './spring.js';
import { Prints } from './prints.js';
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

// Sunset look, from the club's palette: Smoky black 110703, Licorice 230F08, Black bean 34170D, Kobicha 6E3C19,
// Chamoisee A7795E. Close to monochrome, with warm highlights that bloom and halate.
const HOME_LOOK = {
  paint: { enabled: false },
  rays: { enabled: true, allDepth: true, strength: 0.42, density: 0.94, decay: 0.962, threshold: 0.8, radius: 1.35, color: '#e0ab88' },
  dof: { enabled: true, maxBlur: 30, sharpBias: 0.6, boost: 1.0 },
  bloom: { strength: 0.1, radius: 0.85 },
  halation: { strength: 0.6, threshold: 0.75, radius: 0.75, color: '#c8703c', edge: 1.0 },
  film: {
    exposure: 1.06, temperature: 0.1, todShift: 0, todSplit: 1, tint: 0.02, contrast: 1.12, saturation: 0.62, crosstalk: 0.12,
    toe: 0.2, shoulder: 0.88, blackLift: 0.018, shadowTint: '#2a180d', highlightTint: '#dcb498', split: 0.5, fade: 0.0, bw: false,
  },
  lensfx: { grain: 0.46, grainSize: 1.0, grainColor: 0.2, grainFps: 24, vignette: 0.9, optical: 1.0, aberration: 0.45, weave: 0.35, flicker: 0.03 },
  dust: { enabled: true, count: 320, strength: 1.1, size: 1.0 },
  perf: { view: 'final' },
};

// The home follows the viewfinder's time of day. Sunset is the studio; sunrise, noon and night
// open the room onto the sea: the viewfinder's own sky, sun glint, fog bank and moon behind the camera.
const HORIZON = -1.6;   // degrees: where the sea meets the sky in the home frame
const MODES = {
  studio: { el: 15, glow: 0.05 },
  sunrise: {
    el: 6, glow: 0.2, sun: { az: 17, el: HORIZON + 3.4 }, skyGain: 0.8,
    key: { pos: [0.6, 0.34, -1.85], color: '#ffc0a0', i: 13, angle: 0.62, penumbra: 0.9 },
    fill: { pos: [-0.95, 0.55, 1.45], color: '#ffd2cf', i: 2.8, angle: 0.75, penumbra: 1 },
    hemi: { sky: '#d8a0a8', ground: '#2a1c20', i: 0.7 },
    floor: { color: '#1d1417', roughness: 0.24 },
    dust: { color: '#ffe0cf', count: 280, strength: 1.3, size: 1.0 },
    look: {
      rays: { allDepth: false, strength: 0.36, threshold: 0.7, radius: 1.3, decay: 0.957, color: '#ffc7ae' },
      bloom: { strength: 0.13 }, halation: { strength: 0.6, threshold: 0.75, color: '#ff5a3a' },
      film: { exposure: 0.95, temperature: 0.02, tint: 0.05, contrast: 1.12, saturation: 0.92, shadowTint: '#22141f', highlightTint: '#ffd9c8', split: 0.4, toe: 0.12 },
      lensfx: { grain: 0.36, vignette: 0.75 },
    },
  },
  noon: {
    el: 6, glow: 0.24, sun: { az: 19, el: HORIZON + 4.6 }, skyGain: 0.74,
    key: { pos: [0.62, 0.4, -1.85], color: '#fff1da', i: 15, angle: 0.62, penumbra: 0.9 },
    fill: { pos: [-0.95, 0.55, 1.45], color: '#d6e9ff', i: 3.2, angle: 0.75, penumbra: 1 },
    hemi: { sky: '#9cc9f2', ground: '#2a2925', i: 0.95 },
    floor: { color: '#1e1d1b', roughness: 0.22 },
    dust: { color: '#fff7ea', count: 260, strength: 1.3, size: 1.0 },
    look: {
      rays: { allDepth: false, strength: 0.34, threshold: 0.72, radius: 1.25, decay: 0.955, color: '#fff3e0' },
      bloom: { strength: 0.12 }, halation: { strength: 0.45, threshold: 0.8, color: '#ff6a3a' },
      film: { exposure: 0.92, temperature: -0.26, tint: 0, contrast: 1.14, saturation: 1.0, shadowTint: '#0c1a2c', highlightTint: '#e9f5ff', split: 0.35, toe: 0.12 },
      lensfx: { grain: 0.34, vignette: 0.7 },
    },
  },
  night: {
    el: 6, glow: 0.12, sun: { az: 9.5, el: HORIZON + 3.4 }, skyGain: 1.0, stars: true,
    key: { pos: [0.55, 0.3, -1.9], color: '#a7c0ff', i: 6, angle: 0.62, penumbra: 0.9 },
    fill: { pos: [-1.0, 0.38, 1.15], color: '#ffae66', i: 2.4, angle: 0.7, penumbra: 1 },
    hemi: { sky: '#1d2d4e', ground: '#040506', i: 0.4 },
    floor: { color: '#0b0c10', roughness: 0.2 },
    dust: { color: '#d6ff7c', count: 120, strength: 3.6, size: 2.4 },      // fireflies
    look: {
      rays: { allDepth: false, strength: 0.26, threshold: 0.66, radius: 1.2, decay: 0.95, color: '#d2e2ff' },
      bloom: { strength: 0.16 }, halation: { strength: 0.75, threshold: 0.58, color: '#ff5a1e' },
      film: { exposure: 1.0, temperature: -0.34, tint: 0, contrast: 1.12, saturation: 0.8, shadowTint: '#060d1c', highlightTint: '#dbe8ff', split: 0.45, toe: 0.16 },
      lensfx: { grain: 0.55, vignette: 0.95 },
    },
  },
};
const STAR_VERT = /* glsl */`
  attribute vec4 aStar;
  uniform float uTime;
  uniform float uDpr;
  varying float vB;
  void main() {
    vB = aStar.w * (0.65 + 0.35 * sin(uTime * (1.5 + aStar.x * 3.0) + aStar.y * 40.0));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = (1.2 + aStar.z * 1.8) * uDpr;
  }
`;
const STAR_FRAG = /* glsl */`
  varying float vB;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * vB * smoothstep(0.5, 0.0, d), 1.0);
  }
`;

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
  uniform float uSlats;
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
    float slats = mix(1.0, smoothstep(0.35, 0.5, fract((kp.y * 0.8 + kp.x * 0.25) * 34.0)), uSlats);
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
    this.mode = 'studio';
    this.base = deepClone(this.cfg);
    this.sunHome = new THREE.Vector3(0, 0, -1);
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
        uKeyColor: U(new THREE.Color('#ecb795')), uSlats: U(1), uR: U(LENS_R), uTime: U(0), uGain: U(1.6), uGlow: U(2.5), uTexel: U(new THREE.Vector2(1 / 1280, 1 / 720)), uVirtual: U(VIRTUAL_DEPTH), uNear: U(0.01), uFar: U(12),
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
    this.prints = new Prints(this.scene, Math.min(4, this.r.capabilities.getMaxAnisotropy()));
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

    const key = this.key = new THREE.SpotLight('#ffd9b4', 9, 6, 0.36, 0.55, 2);
    key.position.set(-0.95, 1.05, 1.05);
    key.target.position.set(0.05, 0.05, -0.05);
    key.map = this.blinds;
    key.castShadow = true;
    key.shadow.mapSize.setScalar(/low|min/.test(this.shared.tier.name) ? 512 : 1024);
    key.shadow.autoUpdate = false;       // refreshed every other frame in update()
    key.shadow.camera.near = 0.4; key.shadow.camera.far = 3.5;
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.004;
    s.add(key, key.target);

    const rim = this.rim = new THREE.SpotLight('#f5d4b8', 2.2, 5, 0.5, 0.8, 2);
    rim.position.set(0.75, 0.55, -0.85);
    rim.target.position.set(0, 0.05, 0);
    s.add(rim, rim.target);
    this.hemi = new THREE.HemisphereLight('#a7795e', '#230f08', 0.4);
    s.add(this.hemi);
    this.studioLights = {
      key: { pos: key.position.toArray(), color: '#ffd9b4', i: 9, angle: 0.36, penumbra: 0.55, map: this.blinds },
      fill: { pos: rim.position.toArray(), color: '#f5d4b8', i: 2.2, angle: 0.5, penumbra: 0.8 },
      hemi: { sky: '#a7795e', ground: '#230f08', i: 0.4 },
      floor: { color: '#2c1c12', roughness: 0.42 },
      dust: { color: '#e3b597', count: HOME_LOOK.dust.count, strength: HOME_LOOK.dust.strength, size: HOME_LOOK.dust.size },
    };

    // dim studio for reflections in the chrome: one warm softbox where the key is, a thin strip on the right
    const pm = new THREE.PMREMGenerator(this.r);
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(5, 24, 12), new THREE.MeshBasicMaterial({ color: '#110703', side: THREE.BackSide })));
    const panel = (w, h, c, i, pos) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.copy(pos); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(1.6, 1.2, '#f0b893', 6, new THREE.Vector3(-2.2, 2.2, 2.4));
    panel(0.25, 2.4, '#f0d3bf', 3, new THREE.Vector3(2.6, 1.0, -1.6));
    panel(3.0, 0.5, '#2a2a30', 1, new THREE.Vector3(0, 3.5, 0));
    this.envRT = pm.fromScene(env, 0.035);
    this.studioEnv = this.envRT;
    s.environment = this.envRT.texture;
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    pm.dispose();

    // backdrop wall and glossy table
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), new THREE.MeshStandardMaterial({ color: '#86704c', roughness: 0.96, metalness: 0 }));
    wall.position.set(0, 1.1, -0.7);
    wall.receiveShadow = true;
    s.add(wall);
    this.wall = wall;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshStandardMaterial({
      color: '#2c1c12', roughness: 0.4, metalness: 0.0, transparent: true, opacity: 0.86, envMapIntensity: 0.6,
    }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0.6);
    floor.receiveShadow = true;
    floor.renderOrder = 2;
    s.add(floor);
    this.floor = floor;
    // outdoors: a dark underside so the open sky never shows through the glossy (semi-transparent) table
    this.under = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ color: '#000' }));
    this.under.rotation.x = -Math.PI / 2;
    this.under.visible = false;
    s.add(this.under);
    this.buildStars();
  }

  buildStars() {
    const n = 900, pos = new Float32Array(n * 3), st = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const az = (Math.random() * 2 - 1) * Math.PI;
      const el = (HORIZON + 1.5) * DEG + Math.asin(Math.random()) * 1.2;
      const r = 8;
      pos.set([Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, -Math.cos(az) * Math.cos(el) * r], i * 3);
      const b = Math.pow(Math.random(), 3);
      st.set([Math.random(), Math.random(), b, 0.6 + b * 4.0], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aStar', new THREE.BufferAttribute(st, 4));
    this.starMat = new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { uTime: U(0), uDpr: U(1) },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.stars = new THREE.Points(geo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.visible = false;
    this.scene.add(this.stars);
  }

  /* ───── time of day, from the viewfinder ───── */
  /** Called whenever the home is shown after the viewfinder has rendered: copies its sky and picks the mode. */
  setWorld(world, timeKey) {
    if (!world?.skyMat) return;
    if (!this.skyMat) {
      this.skyMat = world.skyMat.clone();                     // same shader and program, uniforms of its own
      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(6, 48, 24), this.skyMat);
      this.skyMesh.frustumCulled = false;
      this.skyMesh.renderOrder = -10;
      this.skyMesh.visible = false;
      this.scene.add(this.skyMesh);
    }
    this.world = world;
    const mode = timeKey !== 'studio' && MODES[timeKey] ? timeKey : 'studio';
    const changed = mode !== this.mode;
    this.mode = mode;
    if (mode !== 'studio') this.syncSky();
    if (changed || mode !== 'studio') this.applyMode(changed);
  }

  syncSky() {
    const src = this.world.skyMat.uniforms, dst = this.skyMat.uniforms;
    for (const k in src) {
      const v = src[k].value;
      if (v && typeof v.copy === 'function' && dst[k].value && typeof dst[k].value.copy === 'function') dst[k].value.copy(v);
      else dst[k].value = v;
    }
    const m = MODES[this.mode];
    // the sun (or moon) placed in the home frame: low, beside the camera, so it shows and lays its glint on the sea
    const a = m.sun.az * DEG, e = m.sun.el * DEG;
    this.sunHome.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    dst.uSunDir.value = this.sunHome; dst.uFogSunDir.value = this.sunHome;
    dst.uDip.value = HORIZON * DEG;
    dst.uExposure.value = src.uExposure.value * m.skyGain;
  }

  applyMode(rebuildEnv) {
    const outdoor = this.mode !== 'studio';
    const m = outdoor ? MODES[this.mode] : this.studioLights;
    this.base = deepMerge(deepMerge(deepClone(DEFAULTS), deepClone(HOME_LOOK)), deepClone(outdoor ? MODES[this.mode].look : {}));
    this.cfg = deepClone(this.base);
    const L = (light, p, withMap) => {
      light.position.fromArray(p.pos); light.color.set(p.color); light.angle = p.angle; light.penumbra = p.penumbra;
      if (withMap !== undefined) light.map = withMap;
    };
    L(this.key, m.key, outdoor ? null : this.blinds);
    L(this.rim, m.fill);
    this.key.target.position.set(0, 0.05, 0);
    this.keyI = m.key.i; this.rim.intensity = m.fill.i;
    this.lensMat.uniforms.uSlats.value = outdoor ? 0 : 1;
    this.lensMat.uniforms.uKeyColor.value.set(outdoor ? m.key.color : '#ecb795');
    this.hemi.color.set(m.hemi.sky); this.hemi.groundColor.set(m.hemi.ground); this.hemi.intensity = m.hemi.i;
    this.floor.material.color.set(m.floor.color); this.floor.material.roughness = m.floor.roughness;
    this.dustMat.uniforms.uColor.value.set(m.dust.color);
    Object.assign(this.cfg.dust, { count: m.dust.count, strength: m.dust.strength, size: m.dust.size });
    Object.assign(this.base.dust, { count: m.dust.count, strength: m.dust.strength, size: m.dust.size });
    this.wall.visible = !outdoor;
    if (this.skyMesh) this.skyMesh.visible = outdoor;
    this.stars.visible = !!(outdoor && MODES[this.mode].stars);
    // outdoors the table is a short ledge, so the sea shows past its edge
    if (outdoor) { this.floor.scale.set(1, 0.68, 1); this.floor.position.set(0, 0, -0.15 + 2 * 0.68); }
    else { this.floor.scale.set(1, 1, 1); this.floor.position.set(0, 0, 0.6); }
    this.under.visible = outdoor;
    this.under.scale.copy(this.floor.scale); this.under.position.set(0, -0.12, this.floor.position.z);
    // reflections in the chrome and glass: the studio softboxes, or the open sky
    if (outdoor && rebuildEnv !== false) {
      const pm = new THREE.PMREMGenerator(this.r);
      const env = new THREE.Scene();
      env.add(new THREE.Mesh(this.skyMesh.geometry, this.skyMat));
      const rt = pm.fromScene(env, 0.02, 0.1, 50);
      pm.dispose();
      if (this.skyEnv) this.skyEnv.dispose();
      this.skyEnv = rt;
    }
    this.scene.environment = (outdoor ? this.skyEnv : this.studioEnv).texture;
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
    this.prints?.place();
  }

  /* ───── input (bound by the site, which routes pointer events here while home is active) ───── */
  zoomBy(d) { this.zoomTo(this.z.target + d); }
  zoomTo(v) {
    if (this.entering) return;
    this.z.set(clamp(v, 0, 1.12));
    if (this.z.target > 1.04) this.trigger();
  }
  setParallax(nx, ny) { this.par.x.set(nx); this.par.y.set(ny); }
  hitLens(x, y) {
    if (!this.ready) return false;
    this.raycaster.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
    return this.raycaster.intersectObject(this.lens, false).length > 0;
  }
  /** Which print on the table is under the pointer (-1: none, or already zooming in). */
  hitPrint(x, y) { return this.ready && this.z.target < 0.12 ? this.prints.hit(x, y, this.camera) : -1; }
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
    if ((this.frameNo = (this.frameNo || 0) + 1) % 2 || !dt) this.key.shadow.needsUpdate = true;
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
    const el = ((MODES[this.mode].el) - this.par.y.value * 4) * k * DEG;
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
    this.N = mix(14, 4.0, smooth(0.15, 0.9, z));
    // a picked-up print takes the focus
    if (z > 0.12) this.prints.hover = -1;
    const print = this.prints.update(dt, this.camera, MODES[this.mode].glow);
    this.focusM = mix(this.focusM, print.dist, print.up);
    this.focal = focal;

    // lens shader: camera and key light in the glass's own frame
    const inv = new THREE.Matrix4().copy(this.lens.matrixWorld).invert();
    const u = this.lensMat.uniforms;
    u.uCamLocal.value.copy(this.camera.position).applyMatrix4(inv);
    u.uKeyLocal.value.copy(this.key.position).sub(this.lensWorld).normalize().transformDirection(inv);
    u.uGain.value = mix(0.5, 1.15, smooth(0.2, 0.9, z));
    u.uGlow.value = mix(1.6, 4.0, smooth(0.2, 0.9, z));
    // the beams thin out as we look into the glass, so they don't fog the reflection
    const B = this.base;
    this.cfg.rays.strength = B.rays.strength * (1 - 0.85 * smooth(0.15, 0.75, z));
    const look = smooth(0.2, 0.9, z);
    this.cfg.halation.threshold = mix(B.halation.threshold, 0.86, look);
    this.cfg.halation.strength = mix(B.halation.strength, 0.5, look);
    this.cfg.film.saturation = mix(B.film.saturation, 0.85, look);
    this.cfg.film.temperature = mix(B.film.temperature, 0.04, look);
    this.cfg.film.split = mix(B.film.split, 0.2, look);
    if (this.mode !== 'studio' && this.skyMat) {
      const su = this.skyMat.uniforms;
      su.uTime.value += dt; su.uSeaTime.value += dt;
      this.starMat.uniforms.uTime.value = this.time; this.starMat.uniforms.uDpr.value = this.pr || 1;
    }
    u.uTime.value = this.time; u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;

    // light breathing very slightly, like a tungsten lamp
    this.key.intensity = (this.keyI ?? 9) * (1 + Math.sin(this.time * 7.3) * 0.006 + Math.sin(this.time * 1.7) * 0.01);
    return z;
  }

  /** Something is being moved (zoom, pointer, a print in the air), so every frame counts. */
  get lively() { return !this.z.idle || !this.par.x.idle || !this.par.y.idle || this.prints.items.some((i) => !i.lift.idle); }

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
    const src = this.mode !== 'studio' ? this.camera.position.clone().addScaledVector(this.sunHome, 5) : this.key.position.clone();
    const kp = src.project(this.camera);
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
      if (this.mode !== 'studio') u.uSunDir.value.copy(this.sunHome); else u.uSunDir.value.copy(this.key.position).sub(this.camera.position).normalize();
      u.uStrength.value = cfg.dust.strength * (1 - smooth(0.6, 1, this.z.value));
      this.dust.geometry.setDrawRange(0, cfg.dust.count);
      this.r.setRenderTarget(target);
      this.r.render(this.dustScene, this.camera);
    }
  }
}
