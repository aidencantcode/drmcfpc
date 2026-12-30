// Instant prints scattered on the home table: random gallery photos, dealt again on every visit.
// Hovering picks one up and turns it to the viewer. The site opens the photo when it is tapped.
import * as THREE from '../assets/vendor/three-0.170.0/three.module.min.js';
import { Spring } from './spring.js';

const DEG = Math.PI / 180;
const W = 0.066, H = 0.08;                 // metres, a little smaller than a real instant print
const TEX_W = 320, TEX_H = Math.round(TEX_W * H / W);
// places on the table, seen from the viewer: [right, towards the viewer, lean in degrees]
const WIDE = [
  [0.116, 0.05, 12], [0.184, 0.006, 16], [0.1, 0.122, 7], [0.172, 0.094, 9], [0.136, -0.085, 26],
  [-0.038, 0.15, 4], [0.21, -0.09, 28],
];
const TALL = [[0.074, 0.05, 14], [-0.07, 0.068, 12], [-0.004, 0.145, 6], [0.09, -0.06, 26], [-0.092, -0.05, 26]];

const shuffled = (a) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
};
const rand = (a, b) => a + Math.random() * (b - a);

export class Prints {
  constructor(scene, maxAniso) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.items = [];
    this.photos = [];
    this.hover = -1;
    this.dealId = 0;
    this.ray = new THREE.Raycaster();
    // one curled sheet shared by every print
    const geo = this.geo = new THREE.PlaneGeometry(W, H, 6, 8);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.0035 * (p.getY(i) / (H / 2)) ** 2 + 0.0015 * (p.getX(i) / (W / 2)) ** 2);
    geo.computeVertexNormals();
    // a hair of soft edge, so the borders stay smooth without multisampling
    const ac = document.createElement('canvas'); ac.width = 256; ac.height = 310;
    const ag = ac.getContext('2d'); ag.fillStyle = '#000'; ag.fillRect(0, 0, 256, 310); ag.fillStyle = '#fff'; ag.fillRect(3, 3, 250, 304);
    const edge = new THREE.CanvasTexture(ac); edge.anisotropy = maxAniso;
    for (let i = 0; i < WIDE.length; i++) {
      const cv = document.createElement('canvas'); cv.width = TEX_W; cv.height = TEX_H;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaMap: edge, transparent: true, depthWrite: true, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.05, roughness: 0.55, envMapIntensity: 0.5, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.items.push({ mesh, tex, cv, rest: new THREE.Object3D(), lift: new Spring(0, { tension: 120, friction: 17, mass: 1 }), slot: null });
    }
  }

  /** Deal a new random hand: other photos, other places. */
  deal(gallery) {
    const id = ++this.dealId;
    this.hover = -1;
    this.photos = shuffled(gallery).slice(0, this.items.length);
    this.items.forEach((it, i) => {
      it.mesh.visible = false; it.loaded = false; it.lift.jump(0);
      it.jit = [rand(-0.01, 0.01), rand(-0.009, 0.009), rand(-26, 26)];
      const g = this.photos[i];
      if (!g) return;
      const img = new Image();
      img.onload = () => { if (id !== this.dealId) return; this.draw(it, img); it.loaded = true; it.mesh.visible = it.slot !== null; };
      img.src = g.thumb || g.src;
    });
    this.place();
  }

  draw(it, img) {
    const g = it.cv.getContext('2d'), m = TEX_W * 0.065, s = TEX_W - m * 2, h = s * 1.02;
    g.fillStyle = '#f4f0e8'; g.fillRect(0, 0, TEX_W, TEX_H);
    const k = Math.max(s / img.width, h / img.height), sw = s / k, sh = h / k;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, m, m, s, h);
    it.tex.needsUpdate = true;
  }

  /** The photos lying on the table right now (a tall screen shows fewer). */
  get shown() { return this.photos.filter((_, i) => this.items[i].slot); }

  /** Lay the prints out for the current screen shape. */
  place() {
    const tall = innerWidth / innerHeight < 0.9;
    const slots = tall ? TALL : WIDE;
    // the viewer stands 12° round to the left of the table's own axis
    const a = -12 * DEG, c = Math.cos(a), s = Math.sin(a);
    this.items.forEach((it, i) => {
      it.slot = i < slots.length ? slots[i] : null;
      it.mesh.visible = !!(it.slot && it.loaded);
      if (!it.slot || !it.jit) return;
      const [u, v, lean] = it.slot, [ju, jv, jr] = it.jit;
      const x = u + (tall ? ju * 0.5 : ju), z = v + jv;
      const o = it.rest;
      o.rotation.set(-Math.PI / 2 + lean * DEG, a + jr * DEG, 0, 'YXZ');
      o.position.set(x * c + z * s, 0.0015 + i * 0.0009 + Math.sin(lean * DEG) * H / 2, -x * s + z * c);
      o.scale.setScalar(tall ? 0.86 : 1);
      o.updateMatrixWorld(true);
    });
  }

  /** Which print is under this screen point (-1: none). The picked-up one also keeps its place on the table. */
  hit(x, y, camera) {
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
    const h = this.items[this.hover];
    if (h?.mesh.visible) {
      if (this.ray.intersectObject(h.mesh, false).length) return this.hover;
      const proxy = this.proxy ||= new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      proxy.matrixWorld.copy(h.rest.matrixWorld);
      if (this.ray.intersectObject(proxy, false).length) return this.hover;
    }
    const r = this.ray.intersectObjects(this.items.filter((i) => i.mesh.visible).map((i) => i.mesh), false)[0];
    return r ? this.items.findIndex((i) => i.mesh === r.object) : -1;
  }

  /** Returns how far the lifted print is up (0..1) and how far it is from the camera, for the focus pull. */
  update(dt, camera, glow) {
    let up = 0, dist = 0;
    const toCam = new THREE.Vector3();
    this.items.forEach((it, i) => {
      if (!it.slot) return;
      const want = i === this.hover ? 1 : 0;
      if (it.lift.target !== want) it.lift.set(want);
      it.lift.update(dt);
      const l = Math.max(0, it.lift.value), m = it.mesh, o = it.rest;
      toCam.copy(camera.position).sub(o.position).normalize();
      m.position.copy(o.position).addScaledVector(toCam, 0.075 * l);
      m.position.y += 0.034 * l;
      m.quaternion.copy(o.quaternion).slerp(camera.quaternion, Math.min(1, l) * 0.9);
      m.scale.copy(o.scale);
      m.renderOrder = l > 0.01 ? 11 : 1;       // up in the air: after the lens glass, which rewrites depth
      m.material.emissiveIntensity = glow + 0.22 * l;
      if (l > up) { up = l; dist = camera.position.distanceTo(m.position); }
    });
    return { up: Math.min(1, up), dist };
  }

  /** Screen point under the lifted print, for its label. */
  labelAt(camera) {
    const it = this.items[this.hover]; if (!it) return null;
    const p = new THREE.Vector3(0, -H / 2, 0).applyMatrix4(it.mesh.matrixWorld).project(camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight };
  }
}
