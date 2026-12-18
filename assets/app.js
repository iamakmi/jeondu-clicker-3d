// 전두 유니버스 · 캐릭터 클릭커 3D 뷰어
// - 뇌 피규어(전두·편이·해미·강이) 자체가 눌리는 버튼 (4mm 트래블)
// - 투명 캡슐 하우징 안에 기계식 스위치(청축 스템 + 스프링)
// - Web Audio "똑딱!" 사운드 · OrbitControls 360° 회전/줌 · STL 내보내기
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------- constants
const BRAIN_SCALE = 1.5287; // cm per normalized unit (tools/gen_brain_mesh.py)
const BRAIN_CY = 1.725; // brain center height above pod top (rest pose, cm)
const FRONT = { cy: -0.08 * BRAIN_SCALE, cz: 0.40 * BRAIN_SCALE, R: 0.70 * BRAIN_SCALE };
const TRAVEL = 0.4; // 4 mm key travel
const FLOOR_Y = -1.15;

function faceZ(x, y) {
  const dy = y - (BRAIN_CY + FRONT.cy);
  const q = FRONT.R * FRONT.R - x * x - dy * dy;
  return FRONT.cz + Math.sqrt(Math.max(0.03, q));
}

// ---------------------------------------------------------------- renderer / scene
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xede5da);

const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(2.2, 3.8, 12);

let userAdjusted = false;

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.rotateSpeed = 0.85;
controls.zoomSpeed = 0.9;
controls.minDistance = 3.5;
controls.maxDistance = 90;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = 1.62;
controls.addEventListener('start', () => {
  userAdjusted = true;
  camTween = null;
});

// environment (soft studio reflections for glass & metal)
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
pmrem.dispose();

// lights
const hemi = new THREE.HemisphereLight(0xfff6ea, 0xb9a38d, 0.55);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xfff1df, 2.5);
keyLight.position.set(6, 11, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(Math.min(2048, (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 1024 : 2048), Math.min(2048, (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 1024 : 2048));
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.02;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 45;
keyLight.target.position.set(0, 1.2, 0);
scene.add(keyLight);
scene.add(keyLight.target);

const fillLight = new THREE.DirectionalLight(0xdbe7ff, 0.7);
fillLight.position.set(-8, 5, 7);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 1.15);
rimLight.position.set(-4, 7, -9);
scene.add(rimLight);

function updateShadowBounds(m) {
  const s = m === 1 ? 7 : 13;
  const c = keyLight.shadow.camera;
  c.left = -s; c.right = s; c.top = s; c.bottom = -s;
  c.updateProjectionMatrix();
}

// shadow catcher floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(120, 120),
  new THREE.ShadowMaterial({ opacity: 0.24, color: 0x38291c })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = FLOOR_Y;
floor.receiveShadow = true;
scene.add(floor);

// ---------------------------------------------------------------- materials
function clayMat(color, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.78,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55),
    clearcoat: 0.05,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.5,
    ...extra,
  });
}
const metalMat = new THREE.MeshStandardMaterial({ color: 0xd9dade, metalness: 1.0, roughness: 0.22, envMapIntensity: 1.2 });
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xa79c8f,
  roughness: 0.03,
  metalness: 0,
  transmission: 0.96,
  thickness: 0.32,
  ior: 1.42,
  attenuationColor: new THREE.Color(0x8d8274),
  attenuationDistance: 5.5,
  clearcoat: 1.0,
  clearcoatRoughness: 0.03,
  envMapIntensity: 1.4,
  specularIntensity: 1.0,
});
const glassDarkMat = glassMat.clone();
glassDarkMat.color = new THREE.Color(0xc8bfb3);
glassDarkMat.attenuationColor = new THREE.Color(0x7d7060);
glassDarkMat.attenuationDistance = 1.6;
glassDarkMat.thickness = 0.3;

// ---------------------------------------------------------------- geometry helpers
function shadowAll(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; }
  });
  return obj;
}
function cylBetween(a, b, r, mat, seg = 14) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return m;
}
function ball(r, mat, sx = 1, sy = 1, sz = 1, seg = 32) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(12, Math.round(seg * 0.66))), mat);
  m.scale.set(sx, sy, sz);
  return m;
}
function torus(R, tube, mat, radialSeg = 14, tubularSeg = 48, arc = Math.PI * 2) {
  return new THREE.Mesh(new THREE.TorusGeometry(R, tube, radialSeg, tubularSeg, arc), mat);
}

// 하단 기계식 스위치 십자(+) 소켓 (뇌 아래에 붙는 보스, 관통 십자 홈)
function buildSocketGeometry() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.55, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  const pts = [
    [0.07, 0.22], [0.07, 0.07], [0.22, 0.07], [0.22, -0.07], [0.07, -0.07], [0.07, -0.22],
    [-0.07, -0.22], [-0.07, -0.07], [-0.22, -0.07], [-0.22, 0.07], [-0.07, 0.07], [-0.07, 0.22],
  ];
  hole.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) hole.lineTo(pts[i][0], pts[i][1]);
  hole.closePath();
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.42, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 2, curveSegments: 48,
  });
  geo.rotateX(-Math.PI / 2); // extrude +Z → +Y
  geo.computeVertexNormals();
  return geo;
}
const socketGeo = buildSocketGeometry();

// ---------------------------------------------------------------- character parts
const EYE_Y = 1.83;
const EYE_X = 0.47;

function buildRoundGlasses(mat, frameMat) {
  // frameMat: not used for round (uniform tube) but kept for signature
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const ring = torus(0.44, 0.052, mat, 14, 64);
    ring.position.set(s * EYE_X, EYE_Y, faceZ(s * EYE_X, EYE_Y) - 0.03);
    ring.rotation.y = s * 0.22;
    g.add(ring);
  }
  const zc = faceZ(EYE_X, EYE_Y) - 0.03 - 0.015;
  g.add(cylBetween(new THREE.Vector3(-0.09, EYE_Y + 0.05, zc + 0.01), new THREE.Vector3(0.09, EYE_Y + 0.05, zc + 0.01), 0.042, mat));
  // temples
  for (const s of [-1, 1]) {
    const a = new THREE.Vector3(s * (EYE_X + 0.44 * Math.cos(0.22)), EYE_Y + 0.02, zc - 0.13);
    const b = new THREE.Vector3(s * 1.50, EYE_Y - 0.03, -0.38);
    g.add(cylBetween(a, b, 0.042, mat));
  }
  return g;
}

function roundedRectPath(target, cx, cy, w, h, r) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  target.moveTo(x0 + r, y0);
  target.lineTo(x1 - r, y0); target.quadraticCurveTo(x1, y0, x1, y0 + r);
  target.lineTo(x1, y1 - r); target.quadraticCurveTo(x1, y1, x1 - r, y1);
  target.lineTo(x0 + r, y1); target.quadraticCurveTo(x0, y1, x0, y1 - r);
  target.lineTo(x0, y0 + r); target.quadraticCurveTo(x0, y0, x0 + r, y0);
}

function buildSquareGlasses(mat) {
  const g = new THREE.Group();
  const zc = faceZ(EYE_X, EYE_Y) - 0.02;
  const makeFrame = (cx) => {
    const w = 0.95, h = 0.88, r = 0.18, t = 0.095;
    const sh = new THREE.Shape();
    roundedRectPath(sh, 0, 0, w, h, r);
    const hp = new THREE.Path();
    roundedRectPath(hp, 0, 0, w - t * 2, h - t * 2, Math.max(0.04, r - t));
    sh.holes.push(hp);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.075, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 10 });
    geo.translate(0, 0, -0.0375);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, EYE_Y - 0.01, zc);
    m.rotation.y = Math.sign(cx) * 0.2;
    return m;
  };
  g.add(makeFrame(-EYE_X), makeFrame(EYE_X));
  g.add(cylBetween(new THREE.Vector3(-0.06, EYE_Y + 0.07, zc), new THREE.Vector3(0.06, EYE_Y + 0.07, zc), 0.045, mat));
  for (const s of [-1, 1]) {
    g.add(cylBetween(new THREE.Vector3(s * (EYE_X + 0.5), EYE_Y + 0.06, zc - 0.12), new THREE.Vector3(s * 1.5, EYE_Y + 0.0, -0.38), 0.045, mat));
  }
  return g;
}

function buildCatEyeGlasses(mat) {
  const g = new THREE.Group();
  const zc = faceZ(EYE_X, EYE_Y) - 0.02;
  const outer = [
    [-0.44, -0.26], [-0.30, -0.42], [0.20, -0.42], [0.58, -0.18], [0.72, 0.26],
    [0.42, 0.20], [0.26, 0.38], [-0.24, 0.40], [-0.44, 0.16],
  ];
  const hc = [0.06, 0.0];
  const holePts = outer.map(([x, y]) => [hc[0] + (x - hc[0]) * 0.78, hc[1] + (y - hc[1]) * 0.78]);
  const makeFrame = (side) => {
    const flip = (pts) => (side < 0 ? pts.map(([x, y]) => [-x, y]).reverse() : pts);
    const oPts = flip(outer), hPts = flip(holePts);
    const sh = new THREE.Shape();
    oPts.forEach(([x, y], i) => (i === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y)));
    sh.closePath();
    const hp = new THREE.Path();
    hPts.forEach(([x, y], i) => (i === 0 ? hp.moveTo(x, y) : hp.lineTo(x, y)));
    hp.closePath();
    sh.holes.push(hp);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.085, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 2 });
    geo.translate(0, 0, -0.0425);
    geo.scale(0.9, 0.9, 1);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(side * EYE_X, EYE_Y - 0.01, zc);
    m.rotation.y = side * 0.2;
    return m;
  };
  g.add(makeFrame(-1), makeFrame(1));
  g.add(cylBetween(new THREE.Vector3(-0.075, EYE_Y + 0.075, zc + 0.01), new THREE.Vector3(0.075, EYE_Y + 0.075, zc + 0.01), 0.05, mat));
  for (const s of [-1, 1]) {
    g.add(cylBetween(new THREE.Vector3(s * (EYE_X + 0.60), EYE_Y + 0.16, zc - 0.12), new THREE.Vector3(s * 1.52, EYE_Y + 0.02, -0.38), 0.045, mat));
  }
  return g;
}

function buildMouth(def, mat) {
  const g = new THREE.Group();
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x4a2116, roughness: 0.55, clearcoat: 0.3 });
  const tongueMat = new THREE.MeshPhysicalMaterial({ color: 0xf2666f, roughness: 0.5, clearcoat: 0.4 });
  const toothMat = new THREE.MeshPhysicalMaterial({ color: 0xfff8f0, roughness: 0.35, clearcoat: 0.6 });

  if (def.mouth === 'open') {
    const y = 1.40;
    const sh = new THREE.Shape();
    sh.moveTo(-0.21, 0.075);
    sh.quadraticCurveTo(0, 0.02, 0.21, 0.075);
    sh.bezierCurveTo(0.22, -0.20, 0.12, -0.275, 0.0, -0.275);
    sh.bezierCurveTo(-0.12, -0.275, -0.22, -0.20, -0.21, 0.075);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 14 });
    geo.translate(0, 0, -0.08);
    const m = new THREE.Mesh(geo, dark);
    m.position.set(0, y, faceZ(0, y) - 0.055);
    g.add(m);
    const t = ball(0.105, tongueMat, 1.0, 0.62, 0.55, 24);
    t.position.set(0, y - 0.085, faceZ(0, y) + 0.03);
    g.add(t);
  } else if (def.mouth === 'smile') {
    const arc = Math.PI * 0.9;
    const m = torus(0.17, 0.04, dark, 12, 32, arc);
    m.geometry.rotateZ(-Math.PI / 2 - arc / 2);
    const y = 1.44;
    m.position.set(0, y, faceZ(0, y) + 0.03);
    g.add(m);
  } else if (def.mouth === 'o') {
    const y = 1.38;
    const m = ball(0.115, dark, 0.92, 1.15, 0.5, 24);
    m.position.set(0, y, faceZ(0, y) + 0.015);
    g.add(m);
  } else if (def.mouth === 'grin') {
    const arc = Math.PI * 0.74;
    const y = 1.36;
    const m = torus(0.205, 0.042, dark, 12, 36, arc);
    m.geometry.rotateZ(-Math.PI / 2 - arc / 2);
    m.position.set(0.015, y, faceZ(0.015, y) + 0.025);
    m.rotation.z = 0.14;
    g.add(m);
    const teeth = new THREE.Mesh(new RoundedBoxGeometry(0.23, 0.082, 0.06, 2, 0.03), toothMat);
    teeth.position.set(0.012, y - 0.072, faceZ(0, y) + 0.04);
    teeth.rotation.z = 0.14;
    g.add(teeth);
  }
  return g;
}

function buildBrows(def, mat) {
  const g = new THREE.Group();
  const arc = Math.PI * 0.8;
  const tilt = def.browTilt || 0;
  for (const s of [-1, 1]) {
    const geo = new THREE.TorusGeometry(0.155, 0.038, 10, 24, arc);
    geo.rotateZ(Math.PI / 2 - arc / 2);
    const m = new THREE.Mesh(geo, mat);
    const y = 2.38;
    m.position.set(s * EYE_X, y, faceZ(s * EYE_X, y) + 0.035);
    m.rotation.z = s * tilt;
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function buildRibbon(mat) {
  const g = new THREE.Group();
  const knot = ball(0.125, mat, 1, 1, 0.85, 24);
  g.add(knot);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.215, 0.46, 24), mat);
    wing.scale.set(1, 1, 0.4);
    wing.rotation.z = s * Math.PI / 2; // 뾰족한 끝이 바깥쪽
    wing.position.set(s * 0.30, 0.03, 0);
    g.add(wing);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.30, 16), mat);
    tail.scale.set(1, 1, 0.42);
    tail.rotation.z = s * (Math.PI / 2 + 1.0);
    tail.position.set(s * 0.20, -0.22, 0.01);
    g.add(tail);
  }
  // 머리 왼쪽 위 표면에 밀착: 표면 노멀 방향으로 세움
  const n = new THREE.Vector3(-0.56, 0.62, 0.50).normalize();
  const p = new THREE.Vector3(0, BRAIN_CY, 0).addScaledVector(n, 1.47);
  g.position.copy(p);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  g.rotateZ(0.35);
  return shadowAll(g);
}

function buildBulb(press, glovePos) {
  const g = new THREE.Group();
  const bulbMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe88f, emissive: 0xffc53a, emissiveIntensity: 0.75, roughness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 0.8,
  });
  const screwMat = new THREE.MeshStandardMaterial({ color: 0xb5b6bb, metalness: 0.95, roughness: 0.32, envMapIntensity: 1.1 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x4a4a50, metalness: 0.6, roughness: 0.5 });

  const bulb = ball(0.36, bulbMat, 1, 1.05, 1, 32);
  bulb.position.set(0, 0.36, 0);
  g.add(bulb);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.11, 24), bulbMat);
  neck.position.set(0, 0.03, 0);
  g.add(neck);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.22, 24), screwMat);
  screw.position.set(0, -0.12, 0);
  g.add(screw);
  for (let i = 0; i < 3; i++) {
    const ridge = torus(0.163, 0.028, screwMat, 8, 28);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = -0.055 - i * 0.065;
    g.add(ridge);
  }
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.09, 16), tipMat);
  tip.position.y = -0.27;
  g.add(tip);

  g.position.set(glovePos.x - 0.30, glovePos.y + 0.30, glovePos.z + 0.06);
  g.rotation.z = 0.16;

  const glow = new THREE.PointLight(0xffd874, 2.2, 5.5, 2);
  glow.position.set(0, 0.4, 0.25);
  g.add(glow);
  return shadowAll(g, true, false);
}

// ---------------------------------------------------------------- character
const GEO = {
  eyeWhite: new THREE.SphereGeometry(0.30, 32, 22),
  pupil: new THREE.SphereGeometry(0.165, 28, 18),
  hl: new THREE.SphereGeometry(0.056, 16, 12),
  hl2: new THREE.SphereGeometry(0.026, 12, 10),
  nose: new THREE.SphereGeometry(0.095, 20, 14),
  blush: new THREE.SphereGeometry(0.17, 24, 16),
  glove: new THREE.SphereGeometry(0.26, 24, 18),
  shoe: new THREE.SphereGeometry(0.30, 28, 20),
  sole: new THREE.SphereGeometry(0.30, 28, 16),
  proxy: new THREE.SphereGeometry(1.72, 16, 12),
};

const CHAR_DEFS = {
  jeondu: { id: 'jeondu', ko: '전두', body: 0xffd451, shade: 0xecb937, blush: 0xff9a8c, mouth: 'open', glasses: 'round', shoes: 0xf7c63e, sole: 0xfff2dc, glove: 0xfff4e4, frame: 0x19191b, bulb: true },
  pyeoni: { id: 'pyeoni', ko: '편이', body: 0xf7a9be, shade: 0xec8fa9, blush: 0xf47c92, mouth: 'smile', glasses: 'round', shoes: 0xef8ea5, sole: 0xfff0ea, glove: 0xfff4f1, frame: 0x19191b, ribbon: 0xe95a84 },
  haemi: { id: 'haemi', ko: '해미', body: 0x8cc9f0, shade: 0x72b5e3, blush: 0xf7a0a0, mouth: 'o', glasses: 'square', shoes: 0x6aaee0, sole: 0xf2f8ff, glove: 0xf7fbff, frame: 0x17181c },
  gangi: { id: 'gangi', ko: '강이', body: 0xe84a40, shade: 0xd23a31, blush: 0xffa58d, mouth: 'grin', glasses: 'cateye', shoes: 0xd83a32, sole: 0xffe9e2, glove: 0xfff1ec, frame: 0x131313, browTilt: 0.36 },
};

function buildCharacter(def, brainGeo, opts) {
  const { x = 0, scale = 1 } = opts || {};
  const root = new THREE.Group();
  root.position.set(x, 0, 0);
  root.scale.setScalar(scale);
  root.userData.isCharacter = true;

  const press = new THREE.Group(); // 눌리면 통째로 내려가는 상단 피규어
  root.add(press);

  const bodyMat = clayMat(def.body);
  const shadeMat = clayMat(def.shade, { roughness: 0.72 });
  const gloveMat = clayMat(def.glove);
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 0.9 });
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x141416, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.0 });
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const frameMat = new THREE.MeshPhysicalMaterial({ color: def.frame, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.18, envMapIntensity: 0.85 });
  const blushMat = clayMat(def.blush, { roughness: 0.85, sheen: 0.2 });
  const shoeMat = clayMat(def.shoes, { roughness: 0.62, clearcoat: 0.25 });
  const soleMat = clayMat(def.sole, { roughness: 0.7 });

  // --- brain body
  const brain = new THREE.Mesh(brainGeo, bodyMat);
  brain.position.y = BRAIN_CY;
  brain.castShadow = true;
  brain.receiveShadow = true;
  press.add(brain);

  // --- face: eyes
  for (const s of [-1, 1]) {
    const ex = s * EYE_X;
    const fz = faceZ(ex, EYE_Y);
    const white = new THREE.Mesh(GEO.eyeWhite, whiteMat);
    white.position.set(ex, EYE_Y, fz - 0.045);
    white.scale.z = 0.5;
    press.add(white);

    const pupil = new THREE.Mesh(GEO.pupil, pupilMat);
    pupil.position.set(ex, EYE_Y, fz + 0.055);
    pupil.scale.z = 0.46;
    press.add(pupil);

    const hl = new THREE.Mesh(GEO.hl, hlMat);
    hl.position.set(ex + 0.062, EYE_Y + 0.065, fz + 0.125);
    hl.scale.z = 0.4;
    press.add(hl);

    const hl2 = new THREE.Mesh(GEO.hl2, hlMat);
    hl2.position.set(ex - 0.04, EYE_Y - 0.055, fz + 0.128);
    press.add(hl2);
  }

  // --- nose, cheeks
  const noseY = 1.74;
  const nose = new THREE.Mesh(GEO.nose, shadeMat);
  nose.position.set(0, noseY, faceZ(0, noseY) + 0.012);
  nose.castShadow = true;
  press.add(nose);

  for (const s of [-1, 1]) {
    const cx = s * 0.8, cy = 1.41;
    const cheek = new THREE.Mesh(GEO.blush, blushMat);
    cheek.position.set(cx, cy, faceZ(cx, cy) - 0.02);
    cheek.scale.set(1, 0.85, 0.32);
    press.add(cheek);
  }

  // --- brows & mouth
  const browMat = clayMat(0x2a2016, { roughness: 0.5, sheen: 0.2 });
  const brows = buildBrows(def, browMat);
  shadowAll(brows);
  press.add(brows);

  const mouth = buildMouth(def, null);
  shadowAll(mouth);
  press.add(mouth);

  // --- glasses
  let glasses;
  if (def.glasses === 'square') glasses = buildSquareGlasses(frameMat);
  else if (def.glasses === 'cateye') glasses = buildCatEyeGlasses(frameMat);
  else glasses = buildRoundGlasses(frameMat);
  shadowAll(glasses);
  press.add(glasses);

  // --- gloves
  const gloveL = new THREE.Mesh(GEO.glove, gloveMat);
  gloveL.position.set(-1.50, 1.48, 0.70);
  gloveL.scale.set(1, 1, 0.92);
  gloveL.castShadow = true;
  press.add(gloveL);
  const thumbL = ball(0.12, gloveMat, 1, 1, 1, 16);
  thumbL.position.set(-1.27, 1.56, 0.93);
  press.add(thumbL);

  const gloveR = ball(0.25, gloveMat, 1, 1, 0.92, 24);
  gloveR.position.set(1.50, 1.24, 0.72);
  gloveR.castShadow = true;
  press.add(gloveR);
  const thumbR = ball(0.11, gloveMat, 1, 1, 1, 16);
  thumbR.position.set(1.31, 1.34, 0.94);
  press.add(thumbR);

  // --- shoes
  for (const s of [-1, 1]) {
    const shoe = new THREE.Mesh(GEO.shoe, shoeMat);
    shoe.position.set(s * 0.52, 0.19, 0.20);
    shoe.scale.set(0.95, 0.62, 1.25);
    shoe.castShadow = true;
    press.add(shoe);
    const sole = new THREE.Mesh(GEO.sole, soleMat);
    sole.position.set(s * 0.52, 0.105, 0.20);
    sole.scale.set(1.02, 0.36, 1.32);
    press.add(sole);
  }

  // --- accessories
  if (def.bulb) {
    press.add(buildBulb(press, { x: -1.50, y: 1.48, z: 0.70 }));
  }
  if (def.ribbon) {
    press.add(buildRibbon(clayMat(def.ribbon, { roughness: 0.62, clearcoat: 0.25 })));
  }

  // --- bottom cross socket (visible inside clear pod + included in STL)
  const socket = new THREE.Mesh(socketGeo, bodyMat);
  socket.position.y = 0.28 - 0.42;
  socket.castShadow = false;
  socket.receiveShadow = false;
  press.add(socket);

  // --- invisible pick proxy
  const proxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
  proxy.position.set(0, 1.72, 0.1);
  proxy.userData.isProxy = true;
  press.add(proxy);

  // --- mechanical switch (blue clicky) inside the pod
  const stem = new THREE.Group();
  root.add(stem);

  const lowerMat = new THREE.MeshStandardMaterial({ color: 0x4b8ff2, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.8 });
  const upperMat = new THREE.MeshStandardMaterial({ color: 0xfbfbf9, roughness: 0.4, metalness: 0.0, envMapIntensity: 0.8 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3d8bff, roughness: 0.36, metalness: 0.0, envMapIntensity: 0.8 });

  const lower = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.45, 0.95, 3, 0.09), lowerMat);
  lower.position.y = -0.855;
  root.add(lower);
  const upper = new THREE.Mesh(new RoundedBoxGeometry(0.80, 0.30, 0.80, 3, 0.08), upperMat);
  upper.position.y = -0.48;
  root.add(upper);
  const stemBody = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.32, 0.34, 2, 0.05), stemMat);
  stemBody.position.y = -0.19;
  stem.add(stemBody);
  const crossA = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.30, 0.095, 2, 0.02), stemMat);
  crossA.position.y = 0.095;
  stem.add(crossA);
  const crossB = new THREE.Mesh(new RoundedBoxGeometry(0.095, 0.30, 0.42, 2, 0.02), stemMat);
  crossB.position.y = 0.095;
  stem.add(crossB);

  // spring coil (visible between housing and socket; compresses on press)
  const springGeo = (() => {
    const pts = [];
    const turns = 4.6, H = 0.40, R = 0.30, N = 110;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * R, t * H, Math.sin(a) * R));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 170, 0.027, 8, false);
  })();
  const spring = new THREE.Mesh(springGeo, metalMat);
  spring.position.y = -0.56;
  root.add(spring);

  return {
    id: def.id, ko: def.ko, def, root, press, stem, spring, proxy,
    state: { pressed: false, t: 0, vel: 0, downAt: 0, releaseTimer: null },
  };
}

// ---------------------------------------------------------------- pod / housing / keyring
function latheGlassProfile(R = 1.5, H = 1.15, rc = 0.24) {
  const pts = [];
  pts.push(new THREE.Vector2(0.001, -H));
  pts.push(new THREE.Vector2(R - rc, -H));
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / n);
    pts.push(new THREE.Vector2(R - rc + rc * Math.cos(a), -H + rc + rc * Math.sin(a)));
  }
  for (let i = 1; i <= n; i++) {
    const a = (Math.PI / 2) * (i / n);
    pts.push(new THREE.Vector2(R - rc + rc * Math.cos(a), -rc + rc * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(0.001, 0));
  return pts;
}

function buildChain(start, end, count, linkR, tube) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(end, start);
  const dn = dir.clone().normalize();
  // normal perpendicular to path
  let n0 = new THREE.Vector3(0, 1, 0).cross(dn);
  if (n0.lengthSq() < 1e-4) n0.set(1, 0, 0);
  n0.normalize();
  const q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n0);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = start.clone().addScaledVector(dir, t);
    p.y -= Math.sin(t * Math.PI) * 0.04;
    const m = new THREE.Mesh(new THREE.TorusGeometry(linkR, tube, 8, 22), metalMat);
    m.position.copy(p);
    const q = q0.clone();
    if (i % 2) q.premultiply(new THREE.Quaternion().setFromAxisAngle(dn, Math.PI / 2));
    m.quaternion.copy(q);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function buildSplitRing(center) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.072, 12, 72), metalMat);
  const b = new THREE.Mesh(new THREE.TorusGeometry(0.90, 0.052, 12, 72), metalMat);
  for (const m of [a, b]) {
    m.rotation.x = Math.PI / 2;
    m.castShadow = true;
    g.add(m);
  }
  b.position.y = 0.065;
  b.rotation.z = 0.4;
  g.position.copy(center);
  g.position.y = FLOOR_Y + 0.072;
  return g;
}

function buildPodGroup() {
  const g = new THREE.Group();
  // 1-gun: 둥근 반투명 캡슐 하우징
  const lathe = new THREE.LatheGeometry(latheGlassProfile(1.5, 1.15, 0.24), 96);
  const pod = new THREE.Mesh(lathe, glassMat);
  pod.castShadow = false;
  g.add(pod);

  const seam = torus(1.497, 0.022, glassDarkMat, 8, 96);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = -0.62;
  g.add(seam);

  // side lug + chain + split ring
  const lug = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.40, 0.34, 3, 0.09), glassMat);
  lug.position.set(1.52 + 0.06, -0.60, 0);
  g.add(lug);

  const loop = torus(0.145, 0.048, metalMat, 10, 28);
  loop.position.set(1.88, -0.68, 0);
  loop.castShadow = true;
  g.add(loop);

  const chainEnd = new THREE.Vector3(2.30, -1.00, 0.16);
  g.add(buildChain(new THREE.Vector3(1.93, -0.72, 0), chainEnd, 4, 0.13, 0.034));
  g.add(buildSplitRing(new THREE.Vector3(3.22, 0, 0.55)));
  return g;
}

function buildBarGroup() {
  const g = new THREE.Group();
  // 4-gun: 슬림 라운드 바(투명 스모크) — 네모 키캡 없음
  const bar = new THREE.Mesh(new RoundedBoxGeometry(12.5, 1.15, 3.3, 6, 0.56), glassMat);
  bar.position.y = -0.575;
  g.add(bar);

  for (const x of [-4.65, -1.55, 1.55, 4.65]) {
    const rim = torus(1.34, 0.05, glassDarkMat, 8, 72);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.012, 0);
    g.add(rim);
  }
  const lug = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.40, 0.34, 3, 0.09), glassMat);
  lug.position.set(-6.25 - 0.05, -0.60, 0);
  g.add(lug);
  const loop = torus(0.145, 0.048, metalMat, 10, 28);
  loop.position.set(-6.60, -0.68, 0);
  loop.castShadow = true;
  g.add(loop);
  const chainEnd = new THREE.Vector3(-6.95, -1.00, 0.16);
  g.add(buildChain(new THREE.Vector3(-6.65, -0.72, 0), chainEnd, 4, 0.13, 0.034));
  g.add(buildSplitRing(new THREE.Vector3(-7.85, 0, 0.55)));
  return g;
}

// ---------------------------------------------------------------- audio (똑딱!)
let audioCtx = null;
let masterGain = null;
let soundOn = true;
function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function playClickSound(kind) {
  if (!soundOn) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.002;
  // 1) sharp switch-leaf click (noise burst through bandpass)
  const dur = 0.05;
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = kind === 'down' ? 2600 : 3400;
  bp.Q.value = 1.1;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.value = kind === 'down' ? 0.75 : 0.42;
  src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(masterGain);
  src.start(t);
  // 2) body "tok"
  const o1 = ctx.createOscillator();
  o1.type = 'triangle';
  const f0 = kind === 'down' ? 235 : 310;
  o1.frequency.setValueAtTime(f0 * 3.8, t);
  o1.frequency.exponentialRampToValueAtTime(f0, t + 0.028);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(kind === 'down' ? 0.5 : 0.26, t);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o1.connect(g1); g1.connect(masterGain);
  o1.start(t); o1.stop(t + 0.1);
  // 3) crisp blue-switch ping
  const o2 = ctx.createOscillator();
  o2.type = 'square';
  o2.frequency.setValueAtTime(kind === 'down' ? 3150 : 2250, t);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.055, t);
  g2.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);
  o2.connect(g2); g2.connect(masterGain);
  o2.start(t); o2.stop(t + 0.03);
  // 4) spring "boing" on release
  if (kind === 'up') {
    const o3 = ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.setValueAtTime(1250, t + 0.02);
    o3.frequency.exponentialRampToValueAtTime(620, t + 0.17);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, t);
    g3.gain.setValueAtTime(0.085, t + 0.02);
    g3.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
    o3.connect(g3); g3.connect(masterGain);
    o3.start(t + 0.02); o3.stop(t + 0.19);
  }
}

// ---------------------------------------------------------------- build scene objects
let brainGeo = null;
const characters = [];
const group1 = new THREE.Group();
const group4 = new THREE.Group();
group4.position.x = 1.3; // center the whole bar+keyring ensemble

let mode = 1;

function activeCharacters() {
  return mode === 1 ? [characters[0]] : characters;
}

function buildAll() {
  // ---- 1구: 전두 단독 캐릭터 클릭커
  const podGroup = buildPodGroup();
  group1.add(podGroup);
  const cj = buildCharacter(CHAR_DEFS.jeondu, brainGeo, { x: 0, scale: 1 });
  group1.add(cj.root);
  characters.push(cj);

  // ---- 4구: 전두·편이·해미·강이 남매
  group4.add(buildBarGroup());
  const order4 = [
    ['jeondu', -4.65], ['pyeoni', -1.55], ['haemi', 1.55], ['gangi', 4.65],
  ];
  for (const [id, x] of order4) {
    const c = buildCharacter(CHAR_DEFS[id], brainGeo, { x, scale: 0.86 });
    group4.add(c.root);
    characters.push(c);
  }

  for (const c of characters) c.proxy.userData.char = c;

  scene.add(group1);
  scene.add(group4);
  group4.visible = false;
}

// ---------------------------------------------------------------- UI state
const btn1 = document.getElementById('btn1');
const btn4 = document.getElementById('btn4');
const btnSound = document.getElementById('btnSound');
const btnSTL = document.getElementById('btnSTL');
const countEl = document.getElementById('count');
const hintEl = document.getElementById('hint');
const popLayer = document.getElementById('popLayer');
const loadingEl = document.getElementById('loading');
let clickCount = 0;
let hintTimer = null;

function showHint() {
  hintEl.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, 7000);
}
function hideHint() {
  hintEl.classList.remove('show');
  clearTimeout(hintTimer);
}

// ---------------------------------------------------------------- camera framing
let camTween = null;
function computeView(m) {
  const aspect = camera.aspect;
  const narrow = aspect < 0.85;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  let halfW, halfH, az, el, tx, ty;
  if (m === 1) {
    halfW = narrow ? 2.6 : 4.45;
    halfH = narrow ? 3.0 : 3.22;
    az = narrow ? 0.10 : 0.14;
    el = narrow ? 0.34 : 0.28;
    tx = narrow ? 0.22 : 0.98;
    ty = 0.98;
  } else {
    halfW = narrow ? 7.1 : 7.9;
    halfH = 2.72;
    az = narrow ? -0.30 : 0.10;
    el = narrow ? 0.40 : 0.33;
    tx = 0;
    ty = 1.22;
  }
  const distW = halfW / (tan * aspect);
  const distH = halfH / tan;
  const dist = Math.max(distW, distH) * 1.05;
  const target = new THREE.Vector3(tx, ty, 0);
  const pos = new THREE.Vector3(
    target.x + Math.sin(az) * Math.cos(el) * dist,
    target.y + Math.sin(el) * dist,
    target.z + Math.cos(az) * Math.cos(el) * dist
  );
  return { pos, target, dist };
}

function flyTo(pos, target, ms = 650) {
  if (!ms) {
    camera.position.copy(pos);
    controls.target.copy(target);
    controls.update();
    camTween = null;
    return;
  }
  camTween = {
    p0: camera.position.clone(), t0: controls.target.clone(),
    p1: pos.clone(), t1: target.clone(),
    start: performance.now(), dur: ms,
  };
}

function setMode(m, animate = true) {
  mode = m;
  group1.visible = m === 1;
  group4.visible = m === 4;
  btn1.classList.toggle('active', m === 1);
  btn4.classList.toggle('active', m === 4);
  btn1.setAttribute('aria-selected', m === 1 ? 'true' : 'false');
  btn4.setAttribute('aria-selected', m === 4 ? 'true' : 'false');
  updateShadowBounds(m);
  // release any held
  for (const c of characters) { if (c.state.pressed) releaseChar(c); }
  const v = computeView(m);
  controls.maxDistance = Math.max(60, v.dist * 2.2);
  userAdjusted = false;
  flyTo(v.pos, v.target, animate ? 620 : 0);
  hideHint();
  setTimeout(() => { if (!clickCount) showHint(); }, animate ? 650 : 100);
}

// ---------------------------------------------------------------- press / release
function pressChar(c) {
  if (c.state.releaseTimer) { clearTimeout(c.state.releaseTimer); c.state.releaseTimer = null; }
  if (c.state.pressed) return;
  c.state.pressed = true;
  c.state.downAt = performance.now();
  clickCount += 1;
  countEl.textContent = String(clickCount);
  hideHint();
  ensureAudio();
  playClickSound('down');
  spawnPop(c);
}

function releaseChar(c) {
  if (c.state.releaseTimer) { clearTimeout(c.state.releaseTimer); c.state.releaseTimer = null; }
  if (!c.state.pressed) return;
  c.state.pressed = false;
  playClickSound('up');
}

function scheduleRelease(c) {
  if (!c.state.pressed) return;
  const held = performance.now() - c.state.downAt;
  const delay = Math.max(0, 85 - held);
  if (c.state.releaseTimer) clearTimeout(c.state.releaseTimer);
  c.state.releaseTimer = setTimeout(() => { c.state.releaseTimer = null; releaseChar(c); }, delay);
}

function spawnPop(c) {
  if (!popLayer) return;
  const v = new THREE.Vector3(0, 3.0, 0.4);
  c.press.localToWorld(v);
  v.project(camera);
  const x = (v.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
  const el = document.createElement('div');
  el.className = 'pop' + (mode === 4 ? ' small' : '');
  el.textContent = '똑!';
  el.style.left = `${x.toFixed(1)}px`;
  el.style.top = `${y.toFixed(1)}px`;
  popLayer.appendChild(el);
  setTimeout(() => el.remove(), 760);
}

// ---------------------------------------------------------------- picking / pointer
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pickChar(ev) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const list = activeCharacters();
  const hits = raycaster.intersectObjects(list.map((c) => c.proxy), false);
  if (hits.length) return hits[0].object.userData.char;
  return null;
}

const heldByPointer = new Map();
let downInfo = null;

canvas.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  const c = pickChar(ev);
  downInfo = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, char: c };
  if (c) {
    controls.enabled = false; // 캐릭터를 누르는 동안은 회전 잠금
    heldByPointer.set(ev.pointerId, c);
    pressChar(c);
  }
}, { capture: true });

canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'mouse') {
    if (downInfo) return;
    canvas.style.cursor = pickChar(ev) ? 'pointer' : 'grab';
  }
});

function endPointer(ev) {
  const c = heldByPointer.get(ev.pointerId);
  if (c) {
    heldByPointer.delete(ev.pointerId);
    scheduleRelease(c);
  }
  if (downInfo && downInfo.id === ev.pointerId) {
    downInfo = null;
    controls.enabled = true;
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// keyboard: Space / Enter → 전두 클릭 (4구에서는 네 남매 모두)
let keyHeld = false;
function keyPress() {
  if (keyHeld) return;
  keyHeld = true;
  for (const c of activeCharacters()) pressChar(c);
}
function keyRelease() {
  if (!keyHeld) return;
  keyHeld = false;
  for (const c of activeCharacters()) scheduleRelease(c);
}
window.addEventListener('keydown', (ev) => {
  if (ev.code !== 'Space' && ev.code !== 'Enter') return;
  const tag = ev.target && ev.target.tagName;
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return; // 버튼 자체 동작에 맡김
  ev.preventDefault(); keyPress();
});
window.addEventListener('keyup', (ev) => {
  if (ev.code !== 'Space' && ev.code !== 'Enter') return;
  const tag = ev.target && ev.target.tagName;
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
  ev.preventDefault(); keyRelease();
});

// ---------------------------------------------------------------- STL export
function collectPositions(root) {
  root.updateWorldMatrix(true, true);
  const chunks = [];
  let total = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.isProxy) return;
    if (o.material && o.material.visible === false) return;
    let g = o.geometry;
    let arr;
    if (g.index) {
      const nonIdx = g.toNonIndexed();
      arr = nonIdx.attributes.position.array;
      chunks.push({ arr, matrix: o.matrixWorld.clone(), tmp: nonIdx });
    } else {
      arr = g.attributes.position.array;
      chunks.push({ arr, matrix: o.matrixWorld.clone(), tmp: null });
    }
    total += arr.length / 3;
  });
  // transform into Float32Array of triangles
  const out = new Float32Array(total * 3);
  let off = 0;
  const v = new THREE.Vector3();
  for (const { arr, matrix } of chunks) {
    for (let i = 0; i < arr.length; i += 3) {
      v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(matrix);
      // 씬 단위(cm) → STL mm
      out[off++] = v.x * 10; out[off++] = v.y * 10; out[off++] = v.z * 10;
    }
  }
  return out;
}

function buildBinarySTL(positionArrays) {
  let triCount = 0;
  for (const p of positionArrays) triCount += p.length / 9;
  const buf = new ArrayBuffer(84 + triCount * 50);
  const dv = new DataView(buf);
  const header = 'Jeondu Universe character clicker top with MX cross socket (unit mm) - jeondu-clicker-3d';
  for (let i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i));
  dv.setUint32(80, triCount, true);
  let o = 84;
  const ax = { x: 0, y: 0, z: 0 };
  for (const p of positionArrays) {
    for (let i = 0; i < p.length; i += 9) {
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2];
      const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const ln = Math.hypot(nx, ny, nz) || 1;
      nx /= ln; ny /= ln; nz /= ln;
      dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
      dv.setFloat32(o + 12, p[i], true); dv.setFloat32(o + 16, p[i + 1], true); dv.setFloat32(o + 20, p[i + 2], true);
      dv.setFloat32(o + 24, p[i + 3], true); dv.setFloat32(o + 28, p[i + 4], true); dv.setFloat32(o + 32, p[i + 5], true);
      dv.setFloat32(o + 36, p[i + 6], true); dv.setFloat32(o + 40, p[i + 7], true); dv.setFloat32(o + 44, p[i + 8], true);
      dv.setUint16(o + 48, 0, true);
      o += 50;
    }
  }
  return { buffer: buf, triCount };
}

function exportSTL() {
  const chars = activeCharacters();
  // rest pose (not pressed) matrices for export
  const saved = chars.map((c) => ({ pressY: c.press.position.y, pressS: c.press.scale.clone(), stemY: c.stem.position.y }));
  for (const c of chars) { c.press.position.y = 0; c.press.scale.set(1, 1, 1); c.stem.position.y = 0; }
  const arrays = chars.map((c) => collectPositions(c.press));
  const { buffer, triCount } = buildBinarySTL(arrays);
  chars.forEach((c, i) => {
    c.press.position.y = saved[i].pressY;
    c.press.scale.copy(saved[i].pressS);
    c.stem.position.y = saved[i].stemY;
  });
  const blob = new Blob([buffer], { type: 'model/stl' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = mode === 1 ? 'jeondu-clicker-jeondu-top.stl' : 'jeondu-clicker-4siblings-top.stl';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { triCount, bytes: buffer.byteLength, filename: a.download };
}

// ---------------------------------------------------------------- events
btn1.addEventListener('click', () => { if (mode !== 1) setMode(1); });
btn4.addEventListener('click', () => { if (mode !== 4) setMode(4); });
btnSound.addEventListener('click', () => {
  soundOn = !soundOn;
  btnSound.textContent = soundOn ? '🔊 소리' : '🔇 소리';
  btnSound.classList.toggle('off', !soundOn);
  if (soundOn) { ensureAudio(); playClickSound('down'); }
});
btnSTL.addEventListener('click', () => {
  btnSTL.classList.add('stl-busy');
  const old = btnSTL.textContent;
  btnSTL.textContent = 'STL 만드는 중…';
  setTimeout(() => {
    try {
      const r = exportSTL();
      btnSTL.textContent = `✓ ${r.triCount.toLocaleString()}면 저장`;
      setTimeout(() => { btnSTL.textContent = old; btnSTL.classList.remove('stl-busy'); }, 1900);
    } catch (err) {
      console.error('STL export failed', err);
      btnSTL.textContent = 'STL 실패';
      setTimeout(() => { btnSTL.textContent = old; btnSTL.classList.remove('stl-busy'); }, 1900);
    }
  }, 30);
});

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!userAdjusted) {
    const v = computeView(mode);
    controls.maxDistance = Math.max(60, v.dist * 2.2);
    flyTo(v.pos, v.target, 0);
  }
}
window.addEventListener('resize', onResize);

// ---------------------------------------------------------------- load & run
async function loadBrainGeometry(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`brain mesh HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'JBRN') throw new Error('invalid brain mesh file');
  const vcount = dv.getUint32(12, true);
  const icount = dv.getUint32(16, true);
  const off = 44;
  const pos = new Float32Array(buf, off, vcount * 3);
  const nor = new Float32Array(buf, off + vcount * 12, vcount * 3);
  const idx = new Uint32Array(buf, off + vcount * 24, icount);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

const clock = new THREE.Clock();

function animate() {
  const dt = Math.min(clock.getDelta(), 0.1);
  // spring press animation (고정 서브스텝 — 프레임이 느린 기기에서도 안정적으로 수렴)
  for (const c of characters) {
    const st = c.state;
    const target = st.pressed ? 1 : 0;
    const k = st.pressed ? 1500 : 430;
    const damp = st.pressed ? 66 : 12;
    const nSub = Math.min(32, Math.max(1, Math.ceil(dt * 240)));
    const h = dt / nSub;
    for (let i = 0; i < nSub; i++) {
      st.vel += (k * (target - st.t) - damp * st.vel) * h;
      st.t += st.vel * h;
      if (st.t < -0.45) { st.t = -0.45; st.vel = 0; }
      if (st.t > 1.25) { st.t = 1.25; st.vel = 0; }
    }
    if (Math.abs(st.t - target) < 0.0005 && Math.abs(st.vel) < 0.002 && !st.pressed) { st.t = 0; st.vel = 0; }

    const t = st.t;
    c.press.position.y = -TRAVEL * t;
    c.stem.position.y = -TRAVEL * t;
    const sqPos = Math.max(0, t), sqNeg = Math.max(0, -t);
    c.press.scale.set(1 + 0.030 * sqPos - 0.016 * sqNeg, 1 - 0.045 * sqPos + 0.028 * sqNeg, 1 + 0.030 * sqPos - 0.016 * sqNeg);
    c.spring.scale.y = Math.max(0.12, 1 - 0.62 * t);
  }

  if (camTween) {
    const k = Math.min(1, (performance.now() - camTween.start) / camTween.dur);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(camTween.p0, camTween.p1, e);
    controls.target.lerpVectors(camTween.t0, camTween.t1, e);
    if (k >= 1) camTween = null;
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

(async function init() {
  try {
    brainGeo = await loadBrainGeometry('./assets/jeondu_brain.bin');
    buildAll();
    setMode(1, false);
    onResize();
    loadingEl.classList.add('hide');
    animate();
    setTimeout(showHint, 450);
    // test hook
    window.__viewer = {
      setMode,
      press: (id) => { const c = characters.find((x) => x.id === id) || characters[0]; pressChar(c); return c.id; },
      release: (id) => { const c = characters.find((x) => x.id === id) || characters[0]; releaseChar(c); return c.id; },
      exportSTL,
      getState: () => ({
        mode, clickCount,
        characters: characters.map((c) => ({ id: c.id, pressed: c.state.pressed, t: +c.state.t.toFixed(3), y: +c.press.position.y.toFixed(3) })),
        camera: camera.position.toArray().map((n) => +n.toFixed(2)),
        target: controls.target.toArray().map((n) => +n.toFixed(2)),
        soundOn,
      }),
      three: THREE, scene, camera, renderer, controls, characters,
    };
    window.__viewerReady = true;
  } catch (err) {
    console.error(err);
    loadingEl.classList.remove('hide');
    loadingEl.classList.add('error');
    loadingEl.textContent = '3D 모델을 불러오지 못했어요: ' + (err && err.message ? err.message : err);
  }
})();
