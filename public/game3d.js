// Roadster Drop: 3D game engine (Three.js). Physics runs in the x/y plane; everything is rendered in 3D.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const DECK = 7, SAFE = 2.0, CAR_C = 0.9; // deck length, safe touchdown speed, car centre height
export const SKINS = {
  white:  { name: 'Pearl',     color: '#f4f6f8', metal: .35, rough: .28 },
  black:  { name: 'Midnight',  color: '#15171b', metal: .6,  rough: .25 },
  red:    { name: 'Ember',     color: '#d9252e', metal: .45, rough: .22 },
  blue:   { name: 'Tide',      color: '#1f7fe0', metal: .5,  rough: .2 },
  gold:   { name: 'Gold rush', color: '#e8b82e', metal: .9,  rough: .18 },
  neon:   { name: 'Neon',      color: '#20d68c', metal: .3,  rough: .3, glow: '#2fe39a' },
  chrome: { name: 'Chrome',    color: '#dfe5ea', metal: 1,   rough: .06 },
};
export function levelConfig(n) {
  return {
    top: Math.min(36, 17.5 + (n - 1) * 2.2),
    gas: Math.max(50, 100 - (n - 1) * 5),
    wind: n < 3 ? 0 : Math.min(3.2, 0.5 + (n - 3) * 0.35),
    pad: n >= 2,
    padW: Math.max(5, 9 - (n - 2) * 0.4),
    gravity: 5.0 + Math.min(1.5, (n - 1) * 0.08),
  };
}

// ---------- textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
let _tex;
function textures() {
  if (_tex) return _tex;
  _tex = {
    road: canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#2a2d33'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = 30 + Math.random() * 40; c.fillStyle = `rgba(${v},${v + 2},${v + 6},.5)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.fillStyle = '#e3b02c'; c.fillRect(0, 20, w, 12); c.fillRect(0, h - 32, w, 12);   // edge lines
      c.fillStyle = '#ececec'; c.fillRect(60, h / 2 - 6, 520, 12);                       // centre dash
      c.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < w; x += 256) c.fillRect(x, 0, 3, h); // joints
    }, true),
    glow: canvasTex(128, 128, (c, w) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, w);
    }),
    smoke: canvasTex(128, 128, (c, w) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, w);
    }),
    sky: canvasTex(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#070a1c'); g.addColorStop(.45, '#16193a'); g.addColorStop(.72, '#47285a'); g.addColorStop(.86, '#c4566a'); g.addColorStop(1, '#ff9a6b');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }),
    windows: canvasTex(64, 128, (c, w, h) => {
      c.fillStyle = '#0b0d16'; c.fillRect(0, 0, w, h);
      for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) if (Math.random() < .32) {
        c.fillStyle = Math.random() < .7 ? '#ffd58a' : '#8fd8ff'; c.globalAlpha = .5 + Math.random() * .5; c.fillRect(x, y, 4, 4);
      }
    }, true),
    pad: canvasTex(512, 256, (c, w, h) => {
      c.fillStyle = 'rgba(10,40,48,.85)'; c.fillRect(0, 0, w, h);
      c.save(); c.beginPath(); c.rect(0, h - 44, w, 30); c.clip();
      for (let x = -40; x < w + 40; x += 40) { c.fillStyle = (x / 40) % 2 ? '#111' : '#f3e14a'; c.beginPath(); c.moveTo(x, h - 14); c.lineTo(x + 20, h - 44); c.lineTo(x + 40, h - 44); c.lineTo(x + 20, h - 14); c.fill(); }
      c.restore();
      c.strokeStyle = '#22d6f2'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#e9fbff'; c.font = '900 58px Arial,sans-serif'; c.textAlign = 'center'; c.fillText('LAND HERE', w / 2, 110);
    }),
  };
  return _tex;
}

// ---------- car model ----------
const PROFILE = [ // side profile, px coords from the original sprite (x 0..157, y down; ground at y=51)
  ['M', 4, 30], ['C', 2, 22, 10, 19, 24, 17], ['L', 52, 9], ['C', 70, 1, 104, 0, 122, 8], ['C', 140, 14, 154, 20, 156, 27],
  ['L', 157, 36], ['C', 157, 41, 152, 42, 146, 42], ['L', 10, 42], ['C', 4, 42, 3, 37, 4, 30],
];
const K = 5.6 / 157;
const px = (x, y) => [(x - 80) * K, (51 - y) * K];
function profileShape(cmds) {
  const s = new THREE.Shape();
  for (const c of cmds) {
    if (c[0] === 'M') s.moveTo(...px(c[1], c[2]));
    else if (c[0] === 'L') s.lineTo(...px(c[1], c[2]));
    else s.bezierCurveTo(...px(c[1], c[2]), ...px(c[3], c[4]), ...px(c[5], c[6]));
  }
  return s;
}
function paintMaterial(skin) {
  const k = SKINS[skin] || SKINS.white;
  const m = new THREE.MeshPhysicalMaterial({ color: k.color, metalness: k.metal, roughness: k.rough, clearcoat: 1, clearcoatRoughness: .08 });
  if (k.glow) { m.emissive = new THREE.Color(k.glow); m.emissiveIntensity = .35; }
  return m;
}
export function buildCar(skin) {
  const root = new THREE.Group(), model = new THREE.Group(); root.add(model); model.position.y = -CAR_C;
  const paint = paintMaterial(skin);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(profileShape(PROFILE), { depth: 1.72, bevelEnabled: true, bevelThickness: .14, bevelSize: .1, bevelSegments: 5, curveSegments: 28 }), paint);
  body.geometry.translate(0, 0, -.86); body.castShadow = true; body.receiveShadow = true; model.add(body);
  // glass house: narrower extrude for a tapered cabin
  const g = new THREE.Shape(); g.moveTo(...px(54, 12)); g.bezierCurveTo(...px(72, 3), ...px(102, 3), ...px(119, 10)); g.lineTo(...px(130, 19)); g.lineTo(...px(58, 20)); g.closePath();
  const glass = new THREE.Mesh(new THREE.ExtrudeGeometry(g, { depth: 1.92, bevelEnabled: true, bevelThickness: .07, bevelSize: .05, bevelSegments: 4, curveSegments: 20 }),
    new THREE.MeshPhysicalMaterial({ color: '#0b0f16', metalness: .2, roughness: .04, clearcoat: 1, transparent: true, opacity: .92 }));
  glass.geometry.translate(0, 0, -.96); glass.castShadow = true; model.add(glass);
  // pillar between windows
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(.09, .5, 2.1), paint); pillar.position.set(...px(93, 12), 0); model.add(pillar);
  // lights: front strip + rear light bar
  const head = new THREE.MeshStandardMaterial({ color: '#e8f6ff', emissive: '#cfeeff', emissiveIntensity: 2.2 });
  const tail = new THREE.MeshStandardMaterial({ color: '#ff2a3a', emissive: '#ff1030', emissiveIntensity: 2.5 });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(.12, .08, 1.5), head); hl.position.set(2.82, px(0, 24)[1], 0); model.add(hl);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, 1.8), tail); tl.position.set(-2.79, px(0, 23)[1], 0); model.add(tl);
  // trim line
  const trim = new THREE.Mesh(new THREE.BoxGeometry(5.0, .05, 1.97), new THREE.MeshStandardMaterial({ color: '#1a1d22', metalness: .8, roughness: .3 }));
  trim.position.set(.1, px(0, 33)[1], 0); model.add(trim);
  // wheels
  const tyreM = new THREE.MeshStandardMaterial({ color: '#111214', roughness: .85 });
  const rimM = new THREE.MeshStandardMaterial({ color: '#b9c1ca', metalness: 1, roughness: .25 });
  const wheels = [];
  for (const wx of [px(36, 0)[0], px(124, 0)[0]]) for (const wz of [-.9, .9]) {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(.39, .39, .3, 32), tyreM); tyre.rotation.x = Math.PI / 2; tyre.castShadow = true; w.add(tyre);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .32, 10), rimM); rim.rotation.x = Math.PI / 2; w.add(rim);
    for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.05, .44, .33), rimM); sp.rotation.z = i * Math.PI / 5 * 2; w.add(sp); }
    w.position.set(wx, .39, wz); model.add(w); wheels.push(w);
  }
  // thruster nozzles + flames
  const noz = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: .9, roughness: .3 });
  const flameM = new THREE.MeshBasicMaterial({ color: '#9fe9ff', transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (const nx of [-1.35, 1.35]) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(.16, .22, .22, 16), noz); n.position.set(nx, .2, 0); model.add(n);
    const f = new THREE.Mesh(new THREE.ConeGeometry(.2, 1.3, 16, 1, true), flameM); f.rotation.x = Math.PI; f.position.set(nx, -.5, 0); f.visible = false; model.add(f); flames.push(f);
  }
  root.name = 'Car'; model.name = 'CarModel';
  wheels.forEach((w, i) => w.name = 'Wheel_' + i); flames.forEach((f, i) => f.name = 'Flame_' + i);
  root.userData = { wheels, flames, paint };
  return root;
}

// ---------- thumbnails (garage, share card) ----------
let thumbR;
const thumbCache = {};
export function carThumb(skin, w = 300, h = 150) {
  const key = skin + w + 'x' + h; if (thumbCache[key]) return thumbCache[key];
  if (!thumbR) {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.toneMapping = THREE.ACESFilmicToneMapping; thumbR.outputColorSpace = THREE.SRGBColorSpace;
  }
  thumbR.setPixelRatio(1); thumbR.setSize(w, h, false);
  const sc = new THREE.Scene(); const pm = new THREE.PMREMGenerator(thumbR);
  sc.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  sc.add(new THREE.HemisphereLight('#ffffff', '#334', 1.2));
  const dl = new THREE.DirectionalLight('#fff', 2); dl.position.set(4, 8, 6); sc.add(dl);
  const car = buildCar(skin); car.rotation.y = -.55; sc.add(car);
  const cam = new THREE.PerspectiveCamera(30, w / h, .1, 100); cam.position.set(0, 2.2, 12.5); cam.lookAt(0, -.15, 0);
  thumbR.render(sc, cam);
  const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(thumbR.domElement, 0, 0);
  pm.dispose(); thumbCache[key] = out; return out;
}

// ---------- engine ----------
export function create(canvas, hooks = {}) {
  const demo = !!hooks.demo;
  const G = { skin: 'white', holding: false, level: 1, score: 0, active: demo, muted: true, bg: false };
  const T = textures();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, demo ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
  const skyTex = T.sky; scene.background = skyTex; scene.fog = new THREE.Fog('#2a1f45', 70, 190);
  const camera = new THREE.PerspectiveCamera(42, 9 / 16, .1, 500);

  scene.add(new THREE.HemisphereLight('#9fb6ff', '#2a1e2e', .9));
  const sun = new THREE.DirectionalLight('#ffe7cf', 2.6); sun.castShadow = true;
  sun.shadow.mapSize.set(demo ? 1024 : 2048, demo ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 30, bottom: -8, near: 1, far: 120 }); sun.shadow.bias = -.0004;
  scene.add(sun, sun.target);
  const flash = new THREE.PointLight('#ffae50', 0, 40, 1.6); scene.add(flash);

  // world: ground, road, curbs, lamps, city, stars
  const world = new THREE.Group(); scene.add(world);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 400), new THREE.MeshStandardMaterial({ color: '#15161c', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.6, -100); ground.receiveShadow = true; world.add(ground);
  const roadTex = T.road.clone(); roadTex.needsUpdate = true; roadTex.repeat.set(400 / 20, 1);
  const roadTop = new THREE.MeshStandardMaterial({ map: roadTex, roughness: .8, metalness: .05 });
  const roadSide = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: .9 });
  const road = new THREE.Mesh(new THREE.BoxGeometry(400, .6, 9), [roadSide, roadSide, roadTop, roadSide, roadSide, roadSide]);
  road.position.set(-60, -.3, -1.6); road.receiveShadow = true; world.add(road);
  const curbM = new THREE.MeshStandardMaterial({ color: '#3a3d44', roughness: .7 });
  for (const z of [3.05, -6.25]) { const c = new THREE.Mesh(new THREE.BoxGeometry(400, .35, .3), curbM); c.position.set(-60, .05, z); c.receiveShadow = c.castShadow = true; world.add(c); }
  const amber = new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff9a2a', emissiveIntensity: 3 });
  const reflectors = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .12, .06), amber, 50);
  for (let i = 0; i < 50; i++) reflectors.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-250 + i * 8, .08, 3.22)); world.add(reflectors);
  // street lamps on the far side
  const poleM = new THREE.MeshStandardMaterial({ color: '#23262d', metalness: .7, roughness: .4 });
  const lampM = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffe2a8', emissiveIntensity: 4 });
  for (let x = -240; x < 120; x += 18) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 9, 8), poleM); p.position.set(x, 4.5, -7.2); p.castShadow = true; world.add(p);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, 2.2), poleM); arm.position.set(x, 8.9, -6.2); world.add(arm);
    const l = new THREE.Mesh(new THREE.BoxGeometry(.5, .15, .9), lampM); l.position.set(x, 8.8, -5.2); world.add(l);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: '#ffd9a0', transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(5, 5, 1); halo.position.set(x, 8.6, -5.2); world.add(halo);
  }
  // city skyline
  const winTex = T.windows; const bM = new THREE.MeshStandardMaterial({ color: '#0d0f18', emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: .9, roughness: .9 });
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bM, 90); const m4 = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) {
    const h = 12 + Math.random() * 55, w = 6 + Math.random() * 10, x = -260 + i * 4.3 + Math.random() * 3, z = -55 - Math.random() * 70;
    m4.compose(new THREE.Vector3(x, h / 2 - .6, z), new THREE.Quaternion(), new THREE.Vector3(w, h, 6 + Math.random() * 8)); city.setMatrixAt(i, m4);
  }
  world.add(city);
  const starG = new THREE.BufferGeometry(); const sp = [];
  for (let i = 0; i < 600; i++) sp.push(-300 + Math.random() * 500, 40 + Math.random() * 120, -150 - Math.random() * 40);
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: '#cfd8ff', size: .6, sizeAttenuation: true, fog: false })); world.add(stars);

  // landing pad
  const padMat = new THREE.MeshStandardMaterial({ map: T.pad, transparent: true, emissive: '#22d6f2', emissiveIntensity: .25, roughness: .6 });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 3.8), padMat); pad.rotation.x = -Math.PI / 2; pad.position.y = .02; pad.receiveShadow = true; scene.add(pad);
  const padGlowM = new THREE.MeshStandardMaterial({ color: '#22d6f2', emissive: '#22d6f2', emissiveIntensity: 2.5 });
  const padEdges = [new THREE.Mesh(new THREE.BoxGeometry(.12, .1, 3.8), padGlowM), new THREE.Mesh(new THREE.BoxGeometry(.12, .1, 3.8), padGlowM)];
  padEdges.forEach(e => scene.add(e));

  // structure (rebuilt per level)
  let structure = null;
  const trackM = new THREE.MeshStandardMaterial({ color: '#d3d7dc', metalness: .55, roughness: .32, side: THREE.DoubleSide });
  const railM = new THREE.MeshStandardMaterial({ color: '#d4232b', metalness: .4, roughness: .35, emissive: '#5a0006', emissiveIntensity: .4 });
  const steelM = new THREE.MeshStandardMaterial({ color: '#202329', metalness: .8, roughness: .45 });
  const redM = new THREE.MeshStandardMaterial({ color: '#d4232b', metalness: .35, roughness: .4 });
  function beam(a, b, r, mat, grp) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
    m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; grp.add(m);
  }
  function buildStructure() {
    if (structure) { structure.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(structure); }
    structure = new THREE.Group(); structure.name = 'Structure'; scene.add(structure);
    // track path: lead-in, half loop, deck underside
    const P = [];
    for (let x = -12; x < 0; x += .5) P.push([x, .03, 0, 1]);
    for (let i = 0; i <= 90; i++) { const th = -Math.PI / 2 + i / 90 * Math.PI; P.push([R * Math.cos(th), R + R * Math.sin(th), -Math.cos(th), -Math.sin(th)]); }
    for (let x = -.5; x >= -DECK - .6; x -= .5) P.push([x, DT, 0, -1]);
    // ribbon geometry with thickness
    const W2 = 1.7, TH = .28, pos = [], idx = [];
    P.forEach(([x, y, nx, ny]) => {
      const bx = x - nx * TH, by = y - ny * TH;
      pos.push(x, y, -W2, x, y, W2, bx, by, -W2, bx, by, W2);
    });
    for (let i = 0; i < P.length - 1; i++) {
      const a = i * 4, b = a + 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1);           // riding surface
      idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2); // underside
      idx.push(a, a + 2, b, a + 2, b + 2, b);           // side -z
      idx.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3); // side +z
    }
    const geo0 = new THREE.BufferGeometry(); geo0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo0.setIndex(idx); const geo = geo0.toNonIndexed(); geo.computeVertexNormals(); geo0.dispose();
    const track = new THREE.Mesh(geo, trackM); track.castShadow = track.receiveShadow = true; structure.add(track);
    for (const z of [-W2 - .05, W2 + .05]) {
      const pts = P.filter((_, i) => i % 2 === 0).map(([x, y, nx, ny]) => new THREE.Vector3(x + nx * .14, y + ny * .14, z));
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, .11, 8, false), railM); rail.castShadow = true; structure.add(rail);
    }
    // tower
    const x0 = R + .7, x1 = R + 3.2, zs = [-2.2, 2.2], top = DT + 2.3;
    for (const x of [x0, x1]) for (const z of zs) { const p = new THREE.Mesh(new THREE.BoxGeometry(.28, top, .28), steelM); p.position.set(x, top / 2, z); p.castShadow = true; structure.add(p); }
    const lv = Math.round(top / 2.4);
    for (let i = 0; i < lv; i++) {
      const y0 = i * top / lv, y1 = (i + 1) * top / lv;
      for (const z of zs) { beam(new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y1, z), .07, steelM, structure); beam(new THREE.Vector3(x1, y0, z), new THREE.Vector3(x0, y1, z), .07, steelM, structure); beam(new THREE.Vector3(x0, y1, z), new THREE.Vector3(x1, y1, z), .06, steelM, structure); }
      beam(new THREE.Vector3(x1, y0, zs[0]), new THREE.Vector3(x1, y1, zs[1]), .06, steelM, structure);
    }
    // struts from loop to tower
    for (let i = 1; i < 6; i++) { const th = -Math.PI / 2 + i * Math.PI / 6; for (const z of zs) beam(new THREE.Vector3(R * Math.cos(th) + .2, R + R * Math.sin(th), z * .8), new THREE.Vector3(x0, R + R * Math.sin(th), z), .06, steelM, structure); }
    // deck truss with red beam
    const dL = -DECK - .8, dR = x1 + .2, y1 = DT + .3, y2 = DT + 2.3;
    const red = new THREE.Mesh(new THREE.BoxGeometry(dR - dL, .45, 4.6), redM); red.position.set((dL + dR) / 2, DT + .55, 0); red.castShadow = true; structure.add(red);
    for (const z of zs) {
      beam(new THREE.Vector3(dL, y2, z), new THREE.Vector3(dR, y2, z), .1, steelM, structure);
      for (let x = dL, i = 0; x < dR - .1; x += 1.8, i++) {
        const xn = Math.min(dR, x + 1.8);
        beam(new THREE.Vector3(x, i % 2 ? y1 + .5 : y2, z), new THREE.Vector3(xn, i % 2 ? y2 : y1 + .5, z), .06, steelM, structure);
        beam(new THREE.Vector3(x, y1 + .5, z), new THREE.Vector3(x, y2, z), .05, steelM, structure);
      }
    }
    for (let x = dL; x < dR; x += 3.6) beam(new THREE.Vector3(x, y2, zs[0]), new THREE.Vector3(x, y2, zs[1]), .05, steelM, structure);
  }

  // car
  let car = buildCar(G.skin); scene.add(car);
  function setSkin(s) { G.skin = s; const p = car.position.clone(), q = car.quaternion.clone(), v = car.visible; scene.remove(car); car = buildCar(s); car.position.copy(p); car.quaternion.copy(q); car.visible = v; scene.add(car); }

  // particles (sprite pool)
  const POOL = 320, pool = [];
  for (let i = 0; i < POOL; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.smoke, transparent: true, depthWrite: false })); s.visible = false; scene.add(s);
    pool.push({ s, l: 0 });
  }
  let pi = 0;
  function emit(o) {
    const p = pool[pi = (pi + 1) % POOL]; Object.assign(p, o); p.m = o.l;
    const mt = p.s.material; mt.map = o.k === 'jet' ? T.smoke : T.glow; mt.blending = o.k === 'jet' ? THREE.NormalBlending : THREE.AdditiveBlending;
    mt.color.set(o.c || '#ffffff'); p.s.visible = true; p.s.position.set(o.x, o.y, o.z || 0);
  }
  // debris + confetti
  let debris = [];
  const confG = new THREE.PlaneGeometry(.22, .5), confM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: false });
  const conf = new THREE.InstancedMesh(confG, confM, 220); conf.instanceMatrix.setUsage(THREE.DynamicDrawUsage); conf.count = 0; scene.add(conf);
  const confData = [];
  const cols = ['#ffffff', '#ffffff', '#22d6f2', '#f3e14a', '#d4232b'].map(c => new THREE.Color(c));
  for (let i = 0; i < 220; i++) conf.setColorAt(i, cols[i % cols.length]);

  // audio
  let ac, ng;
  function audio() {
    if (ac || demo) return;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ac.createBufferSource(); n.buffer = b; n.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      ng = ac.createGain(); ng.gain.value = 0; n.connect(f).connect(ng).connect(ac.destination); n.start();
    } catch (e) { ac = null; }
  }
  const tone = fn => { if (ac && !G.muted) try { fn(ac); } catch (e) {} };
  const boom = () => tone(a => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, a.currentTime); o.frequency.exponentialRampToValueAtTime(30, a.currentTime + .6); g.gain.setValueAtTime(.5, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .8); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .8); });
  const cheer = () => tone(a => [523, 659, 784, 1047].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .4); }));

  // HUD (DOM)
  let hud = null;
  if (!demo) {
    hud = document.createElement('div'); hud.className = 'rd-hud';
    hud.innerHTML = `<div class="rd-chip"><b class="rd-lvl"></b><span class="rd-combo"></span><span class="rd-score"></span></div>
      <div class="rd-panel"><div class="rd-row"><b class="rd-gas"></b><b class="rd-state"></b></div><div class="rd-bar"><i></i><s></s></div><div class="rd-sub"></div></div>
      <div class="rd-prompt"><b>TAP TO LAUNCH</b><span class="rd-p1"></span><span>Hold to fire thrusters. Touch down under 2.0 m/s.</span></div>`;
    canvas.parentElement.appendChild(hud);
  }
  const hq = s => hud.querySelector(s); const hc = {};
  const setT = (sel, v) => { if (hc[sel] !== v) { hc[sel] = v; hq(sel).textContent = v; } };

  // state
  let st, cfg, R, DT, ARC, shake = 0, camX = -4, camY = 11;
  function setupDrop() {
    cfg = levelConfig(G.level); R = (cfg.top + 1.8) / 2; DT = 2 * R; ARC = Math.PI * R;
    st = { phase: 'ready', x: -11, y: 0, vx: 0, vy: 0, s: 0, gas: cfg.gas, gasMax: cfg.gas, t: 0, endT: 0, impact: 0, ok: false,
      wind: 0, windT: 0, windTarget: 0, reported: false, rollT: 0, spin: 0,
      padX: cfg.pad ? -DECK - (5 + Math.random() * (5 + Math.min(G.level, 8))) : null, onPad: false };
    buildStructure();
    debris.forEach(d => { scene.remove(d.m); d.m.geometry.dispose(); }); debris = []; confData.length = 0; conf.count = 0;
    pool.forEach(p => { p.l = 0; p.s.visible = false; });
    car.visible = true; placeCarTrack(-11, 0, 0);
    pad.visible = padEdges[0].visible = padEdges[1].visible = st.padX != null;
    if (st.padX != null) { pad.scale.x = cfg.padW; pad.position.x = st.padX; padEdges[0].position.set(st.padX - cfg.padW / 2, .05, 0); padEdges[1].position.set(st.padX + cfg.padW / 2, .05, 0); }
    if (hud) hud.classList.remove('ended');
  }
  function trackPos(s) {
    if (s < ARC) { const th = -Math.PI / 2 + s / R; return { x: R * Math.cos(th), y: R + R * Math.sin(th), a: th + Math.PI / 2 }; }
    return { x: -(s - ARC), y: DT, a: Math.PI };
  }
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1), XA = new THREE.Vector3(1, 0, 0);
  function placeCarTrack(x, y, a) { car.position.set(x - Math.sin(a) * CAR_C, y + .03 + Math.cos(a) * CAR_C, 0); car.quaternion.setFromAxisAngle(ZA, a); }

  function press() {
    audio(); G.holding = true;
    if (st.phase === 'ready') { st.phase = 'drive'; st.vx = Math.sqrt(16 * DT + 60); hooks.onLaunch && hooks.onLaunch(); }
  }
  function release() { G.holding = false; }
  if (!demo) {
    canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); press(); });
    canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
    addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'ArrowUp') && G.active) { e.preventDefault(); if (!e.repeat) press(); } });
    addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowUp') release(); });
  }

  const nozL = new THREE.Vector3(), tmp = new THREE.Vector3();
  function update(dt) {
    st.t += dt; const p = st.phase;
    if (demo) autopilot();
    let speed = 0;
    if (p === 'drive') { st.x += st.vx * dt; speed = st.vx; placeCarTrack(st.x, 0, 0); if (st.x >= 0) { st.phase = 'track'; st.s = 0; st.spd = st.vx; } }
    else if (p === 'track') {
      const h = Math.max(0, trackPos(st.s).y);
      st.spd = Math.max(6, Math.sqrt(Math.max(0, st.vx * st.vx - 16 * h))); speed = st.spd;
      st.s += st.spd * dt; const q = trackPos(st.s); st.x = q.x; st.y = q.y; placeCarTrack(q.x, q.y, q.a);
      if (st.s >= ARC + DECK) { st.phase = 'fly'; st.vx = -st.spd; st.vy = 0; st.y = cfg.top; st.rollT = 0; }
    } else if (p === 'fly') {
      // 3D barrel roll from upside-down to upright, around the car's long axis
      st.rollT += dt; const k = Math.min(1, st.rollT / .85), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      qa.setFromAxisAngle(ZA, Math.PI); qb.setFromAxisAngle(XA, e * Math.PI);
      car.quaternion.copy(qa).multiply(qb);
      const tilt = Math.max(-.12, Math.min(.12, st.vy * -.01)); car.quaternion.multiply(qb.setFromAxisAngle(ZA, tilt));
      const thr = G.holding && st.gas > 0; st.thr = thr;
      if (thr) { st.gas = Math.max(0, st.gas - 24 * dt); st.vy += (9.4 - cfg.gravity) * dt; if (st.vy > 0) st.vy = 0; }
      else st.vy -= cfg.gravity * dt;
      if (cfg.wind) {
        st.windT -= dt; if (st.windT <= 0) { st.windT = 1.2 + Math.random() * 1.5; st.windTarget = (Math.random() * 2 - 1) * cfg.wind; }
        st.wind += (st.windTarget - st.wind) * Math.min(1, dt * 1.5); st.vx += st.wind * dt;
        if (Math.random() < dt * 10) emit({ k: 'wind', x: camX + (st.wind > 0 ? -10 : 10), y: camY - 8 + Math.random() * 22, z: 2 + Math.random() * 4, vx: st.wind * 7, vy: 0, l: 1.4, r: .5, c: '#bcd6ff' });
      }
      st.vx *= Math.pow(.7, dt); st.x += st.vx * dt; st.y += st.vy * dt;
      car.position.set(st.x, st.y + CAR_C, 0);
      speed = Math.abs(st.vx) * .5;
      if (thr) for (const nx of [-1.35, 1.35]) {
        nozL.set(nx, -CAR_C + .1, 0); car.localToWorld(tmp.copy(nozL));
        emit({ k: 'jet', x: tmp.x + (Math.random() - .5) * .2, y: tmp.y - .3, z: (Math.random() - .5) * .4, vx: st.vx * .3 + (Math.random() - .5), vy: -7 - Math.random() * 3, vz: (Math.random() - .5) * 1.5, l: .6, r: .45, c: '#eef4fa' });
      }
      if (st.y <= 0) land();
    }
    // wheels + flames
    st.spin += speed * dt / .39; for (const w of car.userData.wheels) w.rotation.z = -st.spin;
    for (const f of car.userData.flames) { f.visible = !!st.thr; if (st.thr) f.scale.set(1, .8 + Math.random() * .5, 1); }
    if (ng) ng.gain.setTargetAtTime(st.thr && !G.muted ? .22 : 0, ac.currentTime, .03);

    // particles
    for (const q of pool) {
      if (q.l <= 0) { if (q.s.visible) q.s.visible = false; continue; }
      q.l -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = (q.z || 0) + (q.vz || 0) * dt;
      if (q.k === 'fire') { q.vy += 3 * dt; q.r *= 1 + dt * 1.6; } else if (q.k === 'jet') { q.r *= 1 + dt * 2.4; if (q.y < .1) { q.y = .1; q.vy = 0; q.vx += (Math.random() - .5) * 6 * dt; } }
      const a = Math.max(0, q.l / q.m); q.s.position.set(q.x, q.y, q.z);
      if (q.k === 'wind') { q.s.scale.set(3, .06, 1); q.s.material.opacity = a * .5; }
      else { q.s.scale.set(q.r * 2, q.r * 2, 1); q.s.material.opacity = q.k === 'jet' ? a * .7 : a; }
    }
    for (const d of debris) {
      if (d.rest) continue; d.v.y -= 14 * dt; d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
      if (d.m.position.y <= d.h) { d.m.position.y = d.h; d.v.y *= -.35; d.v.x *= .6; d.v.z *= .6; d.w.multiplyScalar(.6); if (Math.abs(d.v.y) < .8) { d.v.y = 0; d.rest = d.v.length() < .3; } }
    }
    if (confData.length) {
      const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
      confData.forEach((c, i) => {
        c.v.y -= 2.2 * dt; c.v.multiplyScalar(Math.pow(.55, dt)); c.p.addScaledVector(c.v, dt); c.p.x += Math.sin(st.t * c.f + c.ph) * dt;
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; if (c.p.y < .05) { c.p.y = .05; c.v.set(0, 0, 0); c.w.set(0, 0, 0); }
        mm.compose(c.p, qq.setFromEuler(e.set(c.r.x, c.r.y, c.r.z)), one); conf.setMatrixAt(i, mm);
      });
      conf.instanceMatrix.needsUpdate = true;
    }
    flash.intensity = Math.max(0, flash.intensity - dt * 120);
    shake = Math.max(0, shake - dt * 2.5);
    padMat.emissiveIntensity = .2 + .15 * Math.sin(st.t * 4);
    if (p === 'ended' && !st.reported && st.t - st.endT > 1.4) { st.reported = true; if (demo) setTimeout(() => { G.level = G.level % 4 + 1; setupDrop(); }, 900); else hooks.onEnd && hooks.onEnd(result()); }
    if (demo && p === 'ready' && st.t > .8) press();
  }

  function autopilot() {
    if (st.phase !== 'fly') { G.holding = false; return; }
    const net = 9.4 - cfg.gravity, need = st.vy < 0 ? st.vy * st.vy / (2 * net) : 0;
    G.holding = st.vy < -1.1 && need >= st.y - .45;
  }

  function land() {
    st.y = 0; st.impact = -st.vy; st.endT = st.t; st.phase = 'ended'; st.thr = false; st.ok = st.impact <= SAFE;
    st.onPad = st.padX != null && Math.abs(st.x - st.padX) <= cfg.padW / 2;
    car.position.y = CAR_C;
    if (st.ok) { cheer(); burstConfetti(); } else { boom(); explode(); }
    if (hud) hud.classList.add('ended');
  }
  function result() {
    if (!st.ok) return { ok: false, impact: st.impact, level: G.level };
    const soft = Math.round(((SAFE - st.impact) / SAFE) * 600), gas = Math.round(st.gas * 6);
    const pad = st.onPad ? 400 + Math.round((1 - Math.abs(st.x - st.padX) / (cfg.padW / 2)) * 300) : 0;
    const base = 500, mult = 1 + .25 * (G.level - 1);
    return { ok: true, impact: st.impact, level: G.level, base, soft, gas, pad, padUsed: st.padX != null, mult, total: Math.round((base + soft + gas + pad) * mult), gasLeft: st.gas };
  }
  function explode() {
    shake = 1.2; flash.position.set(st.x, 2, 2); flash.intensity = 120; car.visible = false;
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI, v = 2 + Math.random() * 8; emit({ k: 'fire', x: st.x + (Math.random() - .5) * 3, y: .6, z: (Math.random() - .5) * 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz: (Math.random() - .5) * 4, l: .5 + Math.random() * .7, r: .5 + Math.random() * .9, c: Math.random() < .5 ? '#ffb347' : '#ff6a2a' }); }
    for (let i = 0; i < 18; i++) emit({ k: 'jet', x: st.x + (Math.random() - .5) * 3, y: .8, z: 0, vx: (Math.random() - .5) * 2, vy: 1.5 + Math.random() * 2, l: 2.2, r: .8, c: '#3a3a3a' });
    const paint = car.userData.paint, tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: .9 });
    for (let i = 0; i < 16; i++) {
      const wheel = i < 4, w = wheel ? .39 : .3 + Math.random() * .9, h = wheel ? .39 : .1 + Math.random() * .35;
      const m = new THREE.Mesh(wheel ? new THREE.CylinderGeometry(.39, .39, .3, 20) : new THREE.BoxGeometry(w, h, .3 + Math.random() * .8), wheel ? tyre : paint);
      if (wheel) m.rotation.x = Math.PI / 2;
      m.position.set(st.x + (Math.random() - .5) * 3, .8, (Math.random() - .5) * 1.5); m.castShadow = true; scene.add(m);
      debris.push({ m, h: wheel ? .39 : h / 2, v: new THREE.Vector3((Math.random() - .5) * 14, 3 + Math.random() * 7, (Math.random() - .5) * 6), w: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10) });
    }
  }
  function burstConfetti() {
    confData.length = 0;
    for (let i = 0; i < 220; i++) confData.push({ p: new THREE.Vector3(camX + (Math.random() - .5) * 16, camY + 8 + Math.random() * 8, (Math.random() - .5) * 8), v: new THREE.Vector3((Math.random() - .5) * 4, -Math.random() * 2, (Math.random() - .5) * 2), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0), f: 2 + Math.random() * 3, ph: Math.random() * 6 });
    conf.count = 220;
  }

  function updateHud() {
    if (!hud) return; const p = st.phase;
    let label, sub;
    if (p === 'ready' || p === 'drive' || p === 'track') { label = 'HOLD TO BRAKE'; sub = 'HOLD TO SLOW THE FALL'; }
    else if (p === 'fly') label = st.thr ? 'THRUST ON' : st.gas <= 0 ? 'EMPTY - COASTING' : 'COASTING';
    else { label = 'FLIGHT ENDED'; sub = st.ok ? (st.onPad ? 'SOFT LANDING - ON THE PAD' : 'SOFT LANDING - CAR INTACT') : `HARD LANDING ${st.impact.toFixed(1)} m/s - CAR DESTROYED`; }
    if (!sub) { sub = `HEIGHT ${Math.max(0, st.y).toFixed(1)} m   DESCENT ${Math.max(0, -st.vy).toFixed(1)} m/s`; if (cfg.wind) sub += `   WIND ${st.wind < 0 ? '←' : '→'} ${Math.abs(st.wind).toFixed(1)}`; }
    setT('.rd-gas', `GAS ${Math.round(st.gas)}%`); setT('.rd-state', label); setT('.rd-sub', sub);
    setT('.rd-lvl', `LEVEL ${G.level}`); setT('.rd-combo', `×${(1 + .25 * (G.level - 1)).toFixed(2)} COMBO`); setT('.rd-score', `SCORE ${G.score.toLocaleString()}`);
    setT('.rd-p1', `Drop ${cfg.top.toFixed(1)} m · ${cfg.gas}% gas${cfg.wind ? ' · wind up to ' + cfg.wind.toFixed(1) : ''}`);
    const bar = hq('.rd-bar i'); bar.style.width = st.gas + '%'; bar.classList.toggle('low', st.gas < 15);
    hq('.rd-bar s').style.left = st.gasMax + '%'; hq('.rd-bar s').style.display = st.gasMax < 100 ? '' : 'none';
    hud.classList.toggle('ready', p === 'ready' && G.active);
  }

  // camera
  function updateCamera(dt) {
    const p = st.phase;
    let tx = (p === 'drive' || p === 'ready') ? Math.min(st.x + 6, 2) : st.x;
    if (st.padX != null && (p === 'fly' || p === 'ended')) tx += Math.max(-3, Math.min(3, (st.padX - st.x) * .25));
    const cy = Math.max(demo ? 10 : (camera.aspect > 1 ? 13 : 14), Math.min(car.position.y, cfg.top + 1) * .55 + 6);
    camX += (tx - camX) * Math.min(1, dt * 3.5); camY += (cy - camY) * Math.min(1, dt * 2.5);
    const aspect = camera.aspect, dist = demo ? (aspect > 1 ? 50 : 56) : (aspect > 1 ? 46 : 50);
    const sx = shake ? (Math.random() - .5) * shake : 0, sy = shake ? (Math.random() - .5) * shake : 0;
    const wide = demo;
    camera.position.set(camX + 4 + sx, camY + (wide ? 2 : 5) + sy, dist); camera.lookAt(camX + 1, camY + (wide ? 1 : 1), 0);
    sun.position.set(camX + 14, 34, 20); sun.target.position.set(camX, 0, 0);
  }

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h > 1 ? 34 : 42;
    // in the wide hero, push the action into the right half so the text on the left stays clear
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  let last = 0, running = true;
  function frame(t) {
    if (!running) return;
    const dt = Math.min(.033, (t - last) / 1000 || 0); last = t;
    if (G.active) update(dt);
    updateCamera(dt); updateHud();
    renderer.render(scene, camera); requestAnimationFrame(frame);
  }
  setupDrop(); if (demo) G.level = 1; requestAnimationFrame(frame);

  return {
    G,
    newRun() { G.level = 1; G.score = 0; G.active = true; setupDrop(); },
    nextLevel(add) { G.score += add; G.level++; setupDrop(); },
    setSkin,
    setBg(on) { G.bg = on; scene.background = on ? null : skyTex; city.visible = stars.visible = ground.visible = !on; scene.fog = on ? null : new THREE.Fog('#2a1f45', 70, 190); },
    pause(v) { G.active = !v; if (v) running = false; else if (!running) { running = true; requestAnimationFrame(frame); } },
    peek() { return st; },
    _parts() { return { scene, structure, road, pad, padEdges, R, DT }; },
  };
}
