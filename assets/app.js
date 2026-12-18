// 전두 유니버스 · 마카롱형 캐릭터 클릭커 3D 뷰어
// - 컨셉 1(마카롱·헤드형 키링): 전신을 없애고 얼굴/머리만 둥글납작한 마카롱 뚜껑으로
// - 윗면 몽글몽글한 뇌 로브 + 아랫면 도톰한 마카롱 껍질(foot)
// - 반투명 슬림 원형 베이스 + 그 사이로 보이는 흰색/청축 기계식 스위치 스템
// - Web Audio "똑딱!" 사운드 · OrbitControls 360° 회전/줌 · STL(mm) 내보내기
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------- constants (cm, root-local: y=0 = base bottom)
const TRAVEL = 0.4;        // 4 mm key travel
const BASE_H = 0.56;       // 슬림 원형 베이스 높이
const BASE_R = 1.5;        // 베이스 반지름
const BASE_TOP = 0.56;     // 베이스 립 윗면
const DISH_Y = BASE_TOP;   // 스템이 솟는 베이스 윗면
const REST_Y = 0.97;       // 마카롱 바닥(휴지 위치) — 립 위 0.41cm 틈새(4mm 트래블 + 여유)
const FLOOR_Y = -0.56;     // 씬 바닥(베이스 바닥과 같음)
const HEAD_H = 3.28;       // 마카롱 헤드 높이 (gen_macaron_mesh.py)
const EYE_X = 0.76;
const EYE_Y = 1.38;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const FACE_Y = 1.78;       // 착용(안경·얼굴) 기준 높이

// ---------------------------------------------------------------- renderer / scene
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(28, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(1.5, 3.0, 12);

let userAdjusted = false;

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.rotateSpeed = 0.85;
controls.zoomSpeed = 0.9;
controls.minDistance = 3.0;
controls.maxDistance = 80;
controls.minPolarAngle = 0.1;
controls.maxPolarAngle = 1.58;
controls.addEventListener('start', () => {
  userAdjusted = true;
  camTween = null;
});

// environment (soft studio reflections for resin & metal)
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
pmrem.dispose();

// lights — 스튜디오 소프트박스 느낌
const hemi = new THREE.HemisphereLight(0xfff6ea, 0xcbbcab, 0.72);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xfff1df, 2.45);
keyLight.position.set(4.5, 9.5, 8.5);
keyLight.castShadow = true;
const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const SH = coarse ? 1024 : 2048;
keyLight.shadow.mapSize.set(SH, SH);
keyLight.shadow.bias = -0.0003;
keyLight.shadow.normalBias = 0.03;
keyLight.shadow.radius = 5;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 50;
keyLight.target.position.set(0, 1.2, 0);
scene.add(keyLight);
scene.add(keyLight.target);

const fillLight = new THREE.DirectionalLight(0xffe9ef, 0.5);
fillLight.position.set(-8, 4.5, 7);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 0.85);
rimLight.position.set(-4, 7, -9);
scene.add(rimLight);

function updateShadowBounds(m) {
  const s = m === 1 ? 6.5 : 12;
  const c = keyLight.shadow.camera;
  c.left = -s; c.right = s; c.top = s; c.bottom = -s;
  c.updateProjectionMatrix();
}

// shadow catcher floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(160, 160),
  new THREE.ShadowMaterial({ opacity: 0.20, color: 0x3b2d22 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = FLOOR_Y - 0.002;
floor.receiveShadow = true;
scene.add(floor);

// 부드러운 접지 그림자(앰비언트 오클루전 블롭)
function makeBlobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 8, 128, 128, 126);
  grd.addColorStop(0, 'rgba(60,42,28,0.55)');
  grd.addColorStop(0.45, 'rgba(60,42,28,0.28)');
  grd.addColorStop(1, 'rgba(60,42,28,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const blobTex = makeBlobTexture();
function makeBlob(w, d, x, z, opacity = 0.55) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, FLOOR_Y + 0.004, z);
  m.renderOrder = 1;
  return m;
}

// ---------------------------------------------------------------- clay grain texture
function makeGrainTexture() {
  const N = 256, L = 64;
  const lat = new Float32Array(L * L);
  for (let i = 0; i < lat.length; i++) lat[i] = Math.random();
  const data = new Uint8Array(N * N * 4);
  const g = (x, y) => lat[((y % L) + L) % L * L + (((x % L) + L) % L)];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * L, fy = (y / N) * L;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = g(x0, y0) * (1 - sx) * (1 - sy) + g(x0 + 1, y0) * sx * (1 - sy) + g(x0, y0 + 1) * (1 - sx) * sy + g(x0 + 1, y0 + 1) * sx * sy;
      const c = Math.round(128 + (v - 0.5) * 140);
      const i = (y * N + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = c;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
const grainTex = makeGrainTexture();

// ---------------------------------------------------------------- materials
function clayMat(color, extra = {}) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.9,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    clearcoat: 0.0,
    envMapIntensity: 0.34,
    bumpMap: grainTex,
    bumpScale: 0.05,
    ...extra,
  });
}
const metalMat = new THREE.MeshStandardMaterial({ color: 0xd9dade, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.25 });

function resinMat(tint, opts = {}) {
  const c = new THREE.Color(tint);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: 0.05,
    metalness: 0.0,
    transmission: 0.97,
    thickness: 0.34,
    ior: 1.47,
    attenuationColor: c.clone().multiplyScalar(0.88),
    attenuationDistance: 3.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.6,
    specularIntensity: 1.0,
    ...opts,
  });
}
const clearBarMat = resinMat(0xc9c4bb, {
  color: 0xc6c0b7, attenuationColor: 0x9a938a, attenuationDistance: 3.2, thickness: 0.3, roughness: 0.03, transmission: 0.96, ior: 1.45, envMapIntensity: 1.9,
});

const switchBlueMat = new THREE.MeshStandardMaterial({ color: 0x3f86ee, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.7 });
const switchWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f8fb, roughness: 0.34, metalness: 0.0, envMapIntensity: 0.7 });
const stemBlueMat = new THREE.MeshStandardMaterial({ color: 0x5a9bf5, roughness: 0.38, metalness: 0.0, envMapIntensity: 0.7 });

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

// 하단 기계식 스위치 십자(+) 소켓 — 마카롱 바닥 안쪽(로컬 y 0..0.42)
function buildSocketGeometry() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.50, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  const w = 0.075, L = 0.22;
  const pts = [
    [w, L], [w, w], [L, w], [L, -w], [w, -w], [w, -L],
    [-w, -L], [-w, -w], [-L, -w], [-L, w], [-w, w], [-w, L],
  ];
  hole.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) hole.lineTo(pts[i][0], pts[i][1]);
  hole.closePath();
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.42, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 48,
  });
  geo.rotateX(-Math.PI / 2); // extrude +Z → +Y (y 0..0.42)
  geo.computeVertexNormals();
  return geo;
}
const socketGeo = buildSocketGeometry();

// 슬림 원형 베이스(반투명 수지) — 가운데 오목한 접시(dish) + 립
function buildBaseGeometry(R = BASE_R) {
  const k = R / BASE_R;
  const top = BASE_TOP, bot = 0.0, rc = 0.11;
  const pts = [];
  const P = (r, y) => pts.push(new THREE.Vector2(r * k, y));
  P(0.001, bot);
  P(R - rc, bot);
  for (let i = 1; i <= 8; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 8);
    P((R - rc) + rc * Math.cos(a), (bot + rc) + rc * Math.sin(a));
  }
  P(R, top - rc);
  for (let i = 1; i <= 8; i++) {
    const a = (Math.PI / 2) * (i / 8);
    P((R - rc) + rc * Math.cos(a), (top - rc) + rc * Math.sin(a));
  }
  P(0.001, top);
  return new THREE.LatheGeometry(pts, 96);
}
const baseGeo = buildBaseGeometry();

// ---------------------------------------------------------------- face snapping to head surface
let headGeo = null;
let surfMesh = null;
const _rc = new THREE.Raycaster();

function blendNormal(n, forward = 0.25) {
  return n.clone().multiplyScalar(1 - forward).add(new THREE.Vector3(0, 0, forward)).normalize();
}

// 얼굴 앞쪽에서 +z → -z 로 쏘아 표면 히트
function faceHit(x, y) {
  _rc.set(new THREE.Vector3(x, y, 8), new THREE.Vector3(0, 0, -1));
  const hit = _rc.intersectObject(surfMesh, false)[0];
  if (!hit) return { p: new THREE.Vector3(x, y, 1.0), n: new THREE.Vector3(0, 0, 1) };
  const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 0, 1);
  if (n.z < 0) n.negate();
  n.normalize();
  return { p: hit.point.clone(), n };
}
// 바깥 방향 벡터로 표면 히트 (리본 등)
function dirHit(dir, center = new THREE.Vector3(0, 1.78, 0)) {
  const d = dir.clone().normalize();
  _rc.set(center.clone().addScaledVector(d, 8), d.clone().negate());
  const hit = _rc.intersectObject(surfMesh, false)[0];
  if (!hit) return { p: center.clone().addScaledVector(d, 1.8), n: d };
  const n = hit.face ? hit.face.normal.clone() : d.clone();
  if (n.dot(d) < 0) n.negate();
  n.normalize();
  return { p: hit.point.clone(), n };
}
// 측면(안경 다리) 히트
function sideHit(s, y, z) {
  _rc.set(new THREE.Vector3(s * 8, y, z), new THREE.Vector3(-s, 0, 0));
  const hit = _rc.intersectObject(surfMesh, false)[0];
  if (!hit) return new THREE.Vector3(s * 1.75, y, z);
  return hit.point.clone();
}

function placeOn(g, hit, n, offset = 0) {
  g.position.copy(hit.p).addScaledVector(n, offset);
  g.quaternion.setFromUnitVectors(Z_AXIS, n);
  return g;
}

// ---------------------------------------------------------------- glasses
function curvedBridge(a, b, lift, mat, r = 0.034) {
  // 브리지 제어점: 두 렌즈 안쪽 끝의 중간보다 살짝 앞(+z)으로 — 얼굴 곡면을 따라 부드럽게
  const ctrl = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, lift, 0.055));
  const curve = new THREE.QuadraticBezierCurve3(a, ctrl, b);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 26, r, 10, false), mat);
}

const GLASS_Z = 0.30; // 눈알 앞면보다 살짝 앞 — 렌즈 중심은 눈 중심과 화면상 정렬

function buildRoundGlasses(mat) {
  const g = new THREE.Group();
  const R = 0.635, tube = 0.034;
  const centers = {};
  for (const s of [-1, 1]) {
    const h = faceHit(s * EYE_X, EYE_Y);
    const n = blendNormal(h.n, 0.30);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 14, 84), mat);
    ring.position.copy(h.p).add(new THREE.Vector3(0, 0, GLASS_Z));
    ring.quaternion.setFromUnitVectors(Z_AXIS, n);
    ring.rotateY(s * 0.05);
    g.add(ring);
    centers[s] = { c: ring.position.clone(), n };
  }
  const a = centers[-1].c.clone().add(new THREE.Vector3(R * 0.97, 0.015, -0.02));
  const b = centers[1].c.clone().add(new THREE.Vector3(-R * 0.97, 0.015, -0.02));
  g.add(curvedBridge(a, b, 0.035, mat, 0.034));
  for (const s of [-1, 1]) {
    const out = centers[s].c.clone().add(new THREE.Vector3(s * R * 0.99, 0.03, -0.04));
    const end = sideHit(s, EYE_Y + 0.05, -0.15).add(new THREE.Vector3(-s * 0.03, 0, 0));
    const midp = out.clone().lerp(end, 0.5).add(new THREE.Vector3(s * 0.12, 0.0, 0.12));
    const curve = new THREE.CatmullRomCurve3([out, midp, end]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.03, 10, false), mat));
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
  const centers = {};
  for (const s of [-1, 1]) {
    const h = faceHit(s * EYE_X, EYE_Y);
    const n = blendNormal(h.n, 0.22);
    const w = 0.98, hh = 0.88, r = 0.21, t = 0.07;
    const sh = new THREE.Shape();
    roundedRectPath(sh, 0, 0, w, hh, r);
    const hp = new THREE.Path();
    roundedRectPath(hp, 0, 0, w - t * 2, hh - t * 2, Math.max(0.04, r - t));
    sh.holes.push(hp);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.062, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 14 });
    geo.translate(0, 0, -0.031);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(h.p).add(new THREE.Vector3(0, 0, GLASS_Z));
    m.quaternion.setFromUnitVectors(Z_AXIS, blendNormal(h.n, 0.30));
    m.rotateY(s * 0.05);
    g.add(m);
    centers[s] = { c: m.position.clone(), n };
  }
  const a = centers[-1].c.clone().add(new THREE.Vector3(0.47, 0.06, -0.02));
  const b = centers[1].c.clone().add(new THREE.Vector3(-0.47, 0.06, -0.02));
  g.add(curvedBridge(a, b, 0.03, mat, 0.034));
  for (const s of [-1, 1]) {
    const out = centers[s].c.clone().add(new THREE.Vector3(s * 0.48, 0.09, -0.03));
    const end = sideHit(s, EYE_Y + 0.06, -0.15).add(new THREE.Vector3(-s * 0.03, 0, 0));
    const midp = out.clone().lerp(end, 0.5).add(new THREE.Vector3(s * 0.12, 0.0, 0.12));
    const curve = new THREE.CatmullRomCurve3([out, midp, end]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.03, 10, false), mat));
  }
  return g;
}

function buildCatEyeGlasses(mat) {
  const g = new THREE.Group();
  // 부드러운 캣아이(윙) 타원 — 바깥 위쪽(+x,+y)으로 살짝 치켜올린다
  const catPts = (rx, ry, n = 72) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      let x = Math.cos(th) * rx;
      let y = Math.sin(th) * ry;
      const w = Math.pow(Math.max(0, Math.cos(th - 0.72)), 5);
      x *= 1 + 0.24 * w;
      y += 0.20 * w;
      out.push([x, y]);
    }
    return out;
  };
  const outer = catPts(0.56, 0.42);
  const inner = catPts(0.56 * 0.80, 0.42 * 0.80);
  const centers = {};
  for (const s of [-1, 1]) {
    const h = faceHit(s * EYE_X, EYE_Y);
    const n = blendNormal(h.n, 0.22);
    const flip = (pts) => (s < 0 ? pts.map(([x, y]) => [-x, y]).reverse() : pts);
    const oPts = flip(outer), hPts = flip(inner);
    const sh = new THREE.Shape();
    oPts.forEach(([x, y], i) => (i === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y)));
    sh.closePath();
    const hp = new THREE.Path();
    hPts.forEach(([x, y], i) => (i === 0 ? hp.moveTo(x, y) : hp.lineTo(x, y)));
    hp.closePath();
    sh.holes.push(hp);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.062, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    geo.translate(0, 0, -0.031);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(h.p).add(new THREE.Vector3(0, 0, GLASS_Z));
    m.quaternion.setFromUnitVectors(Z_AXIS, blendNormal(h.n, 0.30));
    m.rotateY(s * 0.05);
    g.add(m);
    centers[s] = { c: m.position.clone(), n };
  }
  const a = centers[-1].c.clone().add(new THREE.Vector3(0.44, 0.02, -0.02));
  const b = centers[1].c.clone().add(new THREE.Vector3(-0.44, 0.02, -0.02));
  g.add(curvedBridge(a, b, 0.03, mat, 0.034));
  for (const s of [-1, 1]) {
    const out = centers[s].c.clone().add(new THREE.Vector3(s * 0.65, 0.16, -0.03));
    const end = sideHit(s, EYE_Y + 0.10, -0.15).add(new THREE.Vector3(-s * 0.03, 0, 0));
    const midp = out.clone().lerp(end, 0.5).add(new THREE.Vector3(s * 0.12, 0.0, 0.12));
    const curve = new THREE.CatmullRomCurve3([out, midp, end]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.03, 10, false), mat));
  }
  return g;
}

// ---------------------------------------------------------------- mouth / brows / ribbon
const mouthDarkMat = new THREE.MeshPhysicalMaterial({ color: 0x4a1f18, roughness: 0.55, clearcoat: 0.25, envMapIntensity: 0.4 });
const tongueMat = new THREE.MeshPhysicalMaterial({ color: 0xf26d79, roughness: 0.5, clearcoat: 0.4, envMapIntensity: 0.4 });
const toothMat = new THREE.MeshPhysicalMaterial({ color: 0xfffaf2, roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.4 });

function buildMouth(def) {
  const g = new THREE.Group(); // 로컬 XY 평면, +Z 정면
  const MOUTH_Y = 0.74;
  if (def.mouth === 'open' || def.mouth === 'smileOpen') {
    const sc = def.mouth === 'smileOpen' ? 0.84 : 1.0;
    const w = 0.34 * sc, h = 0.30 * sc;
    const sh = new THREE.Shape();
    sh.moveTo(-w, 0.10 * sc);
    sh.quadraticCurveTo(0, 0.20 * sc, w, 0.10 * sc);
    sh.bezierCurveTo(w * 1.02, -0.20 * sc, w * 0.52, -h, 0, -h);
    sh.bezierCurveTo(-w * 0.52, -h, -w * 1.02, -0.20 * sc, -w, 0.10 * sc);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.10, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.028, bevelSegments: 2, curveSegments: 18 });
    geo.translate(0, 0, -0.05);
    g.add(new THREE.Mesh(geo, mouthDarkMat));
    const t = ball(0.155 * sc, tongueMat, 1.0, 0.55, 0.5, 24);
    t.position.set(0.0, -0.185 * sc, 0.055);
    g.add(t);
  } else if (def.mouth === 'o') {
    const m = ball(0.135, mouthDarkMat, 0.95, 1.15, 0.45, 24);
    m.position.z = 0.0;
    g.add(m);
  } else if (def.mouth === 'grin') {
    const arc = Math.PI * 0.72;
    const m = torus(0.235, 0.046, mouthDarkMat, 12, 36, arc);
    m.geometry.rotateZ(-Math.PI / 2 - arc / 2);
    g.add(m);
    const teeth = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.09, 0.07, 2, 0.03), toothMat);
    teeth.position.set(0, -0.075, 0.015);
    g.add(teeth);
  }
  // 표면에 부착
  const hit = faceHit(0, MOUTH_Y);
  const n = blendNormal(hit.n, 0.3);
  placeOn(g, hit, n, 0.012);
  if (def.mouth === 'grin') g.rotateZ(-0.08);
  return g;
}

function buildBrows(def, mat) {
  const g = new THREE.Group();
  const arc = Math.PI * 0.74;
  for (const s of [-1, 1]) {
    const h = faceHit(s * 0.55, 2.36);
    const n = blendNormal(h.n, 0.25);
    const geo = new THREE.TorusGeometry(0.16, 0.045, 10, 26, arc);
    geo.rotateZ(Math.PI / 2 - arc / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(h.p).addScaledVector(n, 0.03);
    m.quaternion.setFromUnitVectors(Z_AXIS, n);
    m.rotateZ(-s * 0.24 + s * (def.browInner || 0));
    g.add(m);
  }
  return g;
}

function buildRibbon(mat) {
  const g = new THREE.Group();
  const knot = ball(0.125, mat, 1, 1, 0.85, 24);
  g.add(knot);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.225, 0.48, 24), mat);
    wing.scale.set(1, 1, 0.42);
    wing.rotation.z = s * Math.PI / 2;
    wing.position.set(s * 0.315, 0.03, 0);
    g.add(wing);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.32, 16), mat);
    tail.scale.set(1, 1, 0.45);
    tail.rotation.z = s * (Math.PI / 2 + 1.0);
    tail.position.set(s * 0.21, -0.23, 0.01);
    g.add(tail);
  }
  const hit = dirHit(new THREE.Vector3(-0.40, 0.62, 0.52));
  g.position.copy(hit.p).addScaledVector(hit.n, 0.03);
  g.quaternion.setFromUnitVectors(Z_AXIS, hit.n);
  g.rotateZ(0.42);
  g.scale.setScalar(1.05);
  return shadowAll(g);
}

// ---------------------------------------------------------------- character
const CHAR_DEFS = {
  jeondu: { id: 'jeondu', ko: '전두', body: 0xffd14b, shade: 0xedb02c, blush: 0xff9a8a, mouth: 'open', glasses: 'round', frame: 0x17171a, base: 0xffcf3a },
  pyeoni: { id: 'pyeoni', ko: '편이', body: 0xf7a4bd, shade: 0xec88a6, blush: 0xf47c97, mouth: 'smileOpen', glasses: 'round', frame: 0x17171a, ribbon: 0xe9507f, base: 0xff9fc0 },
  haemi: { id: 'haemi', ko: '해미', body: 0x86c6f0, shade: 0x69aadb, blush: 0xf7a0a0, mouth: 'o', glasses: 'square', frame: 0x17181c, base: 0x7cc8ff },
  gangi: { id: 'gangi', ko: '강이', body: 0xe64a42, shade: 0xcf3a34, blush: 0xffa58d, mouth: 'grin', glasses: 'cateye', frame: 0x131313, browInner: 0.18, base: 0xff7468 },
};

const GEO = {
  proxy: new THREE.SphereGeometry(1.95, 16, 12),
};

const eyeWhiteMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.45 });
const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x121215, roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 0.75 });
const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

function buildCharacter(def, opts) {
  const { x = 0, scale = 1, y = FLOOR_Y } = opts || {};
  const root = new THREE.Group();
  root.position.set(x, y, 0);
  root.scale.setScalar(scale);
  root.userData.isCharacter = true;

  // ---------- 1) 반투명 슬림 원형 베이스
  const resin = resinMat(def.base);
  const base = new THREE.Mesh(baseGeo, resin);
  base.receiveShadow = false;
  root.add(base);

  // ---------- 2) 기계식 스위치 (베이스 안에 숨은 하우징 + 틈새로 보이는 스템)
  const lower = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.34, 0.86, 3, 0.08), switchWhiteMat);
  lower.position.y = 0.18;
  root.add(lower);
  const upper = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.24, 0.76, 3, 0.06), switchWhiteMat);
  upper.position.y = 0.42;
  root.add(upper);
  const collarRing = torus(0.36, 0.055, switchWhiteMat, 10, 40);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = BASE_TOP + 0.005;
  root.add(collarRing);

  const stem = new THREE.Group();
  root.add(stem);
  const collar = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.12, 0.56, 2, 0.03), stemBlueMat);
  collar.position.y = BASE_TOP + 0.05;
  stem.add(collar);
  const stemBody = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.30, 0.44, 3, 0.05), switchWhiteMat);
  stemBody.position.y = BASE_TOP + 0.21;
  stem.add(stemBody);
  const crossA = new THREE.Mesh(new RoundedBoxGeometry(0.60, 0.34, 0.115, 2, 0.022), switchWhiteMat);
  crossA.position.y = BASE_TOP + 0.52;
  stem.add(crossA);
  const crossB = new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.34, 0.60, 2, 0.022), switchWhiteMat);
  crossB.position.y = BASE_TOP + 0.52;
  stem.add(crossB);

  // 스프링 (접시 위, 누르면 압축)
  const springGeo = (() => {
    const pts = [];
    const turns = 3.6, H = 0.28, R = 0.235, N = 100;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * R, t * H, Math.sin(a) * R));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 150, 0.021, 8, false);
  })();
  const spring = new THREE.Mesh(springGeo, metalMat);
  spring.position.y = BASE_TOP + 0.02;
  root.add(spring);

  // ---------- 3) 마카롱 헤드(상단 캡) — 누르면 내려가는 부분
  const press = new THREE.Group();
  press.position.y = REST_Y;
  root.add(press);

  const bodyMat = clayMat(def.body);
  const shadeMat = clayMat(def.shade, { roughness: 0.92 });
  const frameMat = new THREE.MeshPhysicalMaterial({ color: def.frame, roughness: 0.28, clearcoat: 0.85, clearcoatRoughness: 0.15, envMapIntensity: 0.8 });

  const head = new THREE.Mesh(headGeo, bodyMat);
  head.castShadow = true;
  head.receiveShadow = true;
  press.add(head);

  // 얼굴 부품은 head 메시를 기준으로 표면에 스냅 (headGeo 는 헤드 로컬: y 0..3.444)
  for (const s of [-1, 1]) {
    const h = faceHit(s * EYE_X, EYE_Y);
    const n = blendNormal(h.n, 0.35);
    const eg = new THREE.Group();
    placeOn(eg, h, n, -0.015);

    const white = new THREE.Mesh(new THREE.SphereGeometry(0.46, 40, 28), eyeWhiteMat);
    white.scale.z = 0.46;
    white.position.z = 0.035;
    eg.add(white);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.24, 36, 24), pupilMat);
    pupil.scale.z = 0.48;
    pupil.position.set(-s * 0.02, -0.015, 0.20);
    eg.add(pupil);

    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.066, 18, 14), hlMat);
    h1.scale.z = 0.45;
    h1.position.set(-s * 0.02 + 0.082, -0.015 + 0.088, 0.30);
    eg.add(h1);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.031, 14, 10), hlMat);
    h2.scale.z = 0.5;
    h2.position.set(-s * 0.02 - 0.072, -0.015 - 0.078, 0.295);
    eg.add(h2);

    press.add(eg);
  }

  // 코
  {
    const h = faceHit(0, 1.10);
    const n = blendNormal(h.n, 0.5);
    const nose = ball(0.105, shadeMat, 1, 1, 0.85, 24);
    nose.castShadow = true;
    placeOn(nose, h, n, 0.02);
    press.add(nose);
  }

  // 볼터치
  {
    const blushMat = clayMat(def.blush, { roughness: 0.95, sheen: 0.15 });
    for (const s of [-1, 1]) {
      const h = faceHit(s * 1.14, 0.94);
      const n = blendNormal(h.n, 0.35);
      const ch = ball(0.235, blushMat, 1.0, 0.78, 0.30, 28);
      placeOn(ch, h, n, 0.008);
      press.add(ch);
    }
  }

  // 눈썹 · 입
  const browMat = clayMat(0x261d16, { roughness: 0.5, sheen: 0.2 });
  const brows = buildBrows(def, browMat);
  shadowAll(brows);
  press.add(brows);
  const mouth = buildMouth(def);
  shadowAll(mouth);
  press.add(mouth);

  // 안경
  let glasses;
  if (def.glasses === 'square') glasses = buildSquareGlasses(frameMat);
  else if (def.glasses === 'cateye') glasses = buildCatEyeGlasses(frameMat);
  else glasses = buildRoundGlasses(frameMat);
  shadowAll(glasses);
  press.add(glasses);

  if (def.ribbon) press.add(buildRibbon(clayMat(def.ribbon, { roughness: 0.66, clearcoat: 0.2, bumpScale: 0.02 })));

  // 하단 MX 십자 소켓 (헤드 바닥 안쪽, STL에 포함)
  const socket = new THREE.Mesh(socketGeo, bodyMat);
  socket.position.y = 0.0;
  press.add(socket);

  // 피킹용 프록시
  const proxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
  proxy.position.set(0, 1.78, 0.05);
  proxy.userData.isProxy = true;
  press.add(proxy);

  return {
    id: def.id, ko: def.ko, def, root, press, stem, spring, proxy,
    state: { pressed: false, t: 0, vel: 0, downAt: 0, releaseTimer: null },
  };
}

// ---------------------------------------------------------------- keyring (lug + chain + split ring)
function buildChain(start, end, count, linkR, tube) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(end, start);
  const dn = dir.clone().normalize();
  let n0 = new THREE.Vector3(0, 1, 0).cross(dn);
  if (n0.lengthSq() < 1e-4) n0.set(1, 0, 0);
  n0.normalize();
  const q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n0);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = start.clone().addScaledVector(dir, t);
    p.y -= Math.sin(t * Math.PI) * 0.05;
    const m = new THREE.Mesh(new THREE.TorusGeometry(linkR, tube, 8, 24), metalMat);
    m.position.copy(p);
    const q = q0.clone();
    if (i % 2) q.premultiply(new THREE.Quaternion().setFromAxisAngle(dn, Math.PI / 2));
    m.quaternion.copy(q);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function buildSplitRing(center, R = 0.62) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 12, 72), metalMat);
  const b = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, 0.042, 12, 72), metalMat);
  for (const m of [a, b]) {
    m.rotation.x = Math.PI / 2;
    m.castShadow = true;
    g.add(m);
  }
  b.position.y = 0.055;
  b.rotation.z = 0.4;
  g.position.copy(center);
  g.position.y = FLOOR_Y + 0.06;
  return g;
}

// 1구: 베이스 오른쪽 러그 + 금속 고리 + 체인 + 스플릿 링
function buildKeyring1() {
  const g = new THREE.Group();
  const resin = resinMat(CHAR_DEFS.jeondu.base);
  const lug = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.26, 0.36, 3, 0.08), resin);
  lug.position.set(BASE_R + 0.05, 0.22, 0);
  g.add(lug);
  const loop = torus(0.13, 0.043, metalMat, 10, 30);
  loop.position.set(BASE_R + 0.36, 0.21, 0.0);
  loop.castShadow = true;
  g.add(loop);
  g.add(buildChain(new THREE.Vector3(BASE_R + 0.45, 0.16, 0.03), new THREE.Vector3(2.66, 0.08, 0.38), 4, 0.12, 0.032));
  g.add(buildSplitRing(new THREE.Vector3(3.26, 0, 0.74), 0.60));
  return g;
}

// 4구: 슬림 투명 바 + 왼쪽 러그/고리/체인/스플릿 링
const BAR = { w: 12.1, h: 0.34, d: 2.55, r: 0.16 };

function buildBarGroup() {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new RoundedBoxGeometry(BAR.w, BAR.h, BAR.d, 6, BAR.r), clearBarMat);
  bar.position.y = FLOOR_Y + BAR.h / 2;
  g.add(bar);
  // 캐릭터 베이스 자리 받침 링(은은한 반투명)
  for (const x of charXs()) {
    const rim = torus(1.50 * 0.80 + 0.015, 0.04, clearBarMat, 8, 72);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, FLOOR_Y + BAR.h + 0.01, 0);
    g.add(rim);
  }
  const leftEnd = -BAR.w / 2;
  const lug = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.24, 0.36, 3, 0.08), clearBarMat);
  lug.position.set(leftEnd - 0.06, FLOOR_Y + 0.18, 0);
  g.add(lug);
  const loop = torus(0.13, 0.043, metalMat, 10, 30);
  loop.position.set(leftEnd - 0.36, FLOOR_Y + 0.18, 0.0);
  loop.castShadow = true;
  g.add(loop);
  g.add(buildChain(new THREE.Vector3(leftEnd - 0.45, FLOOR_Y + 0.14, 0.03), new THREE.Vector3(leftEnd - 0.92, FLOOR_Y + 0.08, 0.40), 4, 0.12, 0.032));
  g.add(buildSplitRing(new THREE.Vector3(leftEnd - 1.52, 0, 0.76), 0.58));
  return g;
}

function charXs() {
  return [-4.575, -1.525, 1.525, 4.575];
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
const characters = [];
const group1 = new THREE.Group();
const group4 = new THREE.Group();
group4.position.x = 0.85; // 앙상블(바+키링)을 화면 중앙에

let mode = 1;

function activeCharacters() {
  return mode === 1 ? [characters[0]] : characters;
}

function buildAll() {
  // ---- 1구: 전두 마카롱·헤드형 키링 단독
  const cj = buildCharacter(CHAR_DEFS.jeondu, { x: 0, y: FLOOR_Y, scale: 1 });
  group1.add(cj.root);
  group1.add(buildKeyring1());
  group1.add(makeBlob(5.6, 4.8, 0.05, 0.1, 0.42));
  group1.add(makeBlob(1.8, 1.8, 3.26, 0.74, 0.32));
  characters.push(cj);

  // ---- 4구: 전두·편이·해미·강이 남매가 슬림 투명 바 위에 나란히
  group4.add(buildBarGroup());
  const order4 = ['jeondu', 'pyeoni', 'haemi', 'gangi'];
  order4.forEach((id, i) => {
    const c = buildCharacter(CHAR_DEFS[id], { x: charXs()[i], y: FLOOR_Y + BAR.h, scale: 0.80 });
    group4.add(c.root);
    characters.push(c);
  });
  group4.add(makeBlob(14.2, 4.0, 0.1, 0.05, 0.42));
  group4.add(makeBlob(1.7, 1.7, -BAR.w / 2 - 1.52, 0.76, 0.3));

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
    halfW = narrow ? 3.2 : 4.15;
    halfH = narrow ? 3.3 : 3.2;
    az = narrow ? 0.10 : 0.12;
    el = narrow ? 0.16 : 0.09;
    tx = narrow ? 0.9 : 0.92;
    ty = narrow ? 1.72 : 1.74;
  } else {
    halfW = narrow ? 7.9 : 8.4;
    halfH = narrow ? 3.8 : 2.6;
    az = narrow ? -0.30 : 0.10;
    el = narrow ? 0.32 : 0.22;
    tx = narrow ? 0.3 : 0.2;
    ty = narrow ? 1.15 : 1.25;
  }
  const distW = halfW / (tan * aspect);
  const distH = halfH / tan;
  const dist = Math.max(distW, distH) * 1.04;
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
  const v = new THREE.Vector3(0, 3.72, 0.4);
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
    controls.enabled = false;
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

// keyboard: Space / Enter → 누르기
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
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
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
  const out = new Float32Array(total * 3);
  let off = 0;
  const v = new THREE.Vector3();
  for (const { arr, matrix } of chunks) {
    for (let i = 0; i < arr.length; i += 3) {
      v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(matrix);
      out[off++] = v.x * 10; out[off++] = v.y * 10; out[off++] = v.z * 10; // cm → mm
    }
  }
  return out;
}

function buildBinarySTL(positionArrays) {
  let triCount = 0;
  for (const p of positionArrays) triCount += p.length / 9;
  const buf = new ArrayBuffer(84 + triCount * 50);
  const dv = new DataView(buf);
  const header = 'Jeondu Universe macaron head clicker cap with MX cross socket (unit mm) - jeondu-clicker-3d';
  for (let i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i));
  dv.setUint32(80, triCount, true);
  let o = 84;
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
  const saved = chars.map((c) => ({ pressY: c.press.position.y, pressS: c.press.scale.clone(), rootY: c.root.position.y, scale: c.root.scale.clone() }));
  // 루트 스케일을 걷어내고 cm 원척도로 내보낸다 (4구도 실제 mm 크기 유지)
  for (const c of chars) {
    c.press.position.y = REST_Y;
    c.press.scale.set(1, 1, 1);
    c.root.scale.set(1, 1, 1);
    c.root.position.set(0, 0, 0);
    c.root.updateMatrixWorld(true);
  }
  const arrays = chars.map((c) => collectPositions(c.press));
  const { buffer, triCount } = buildBinarySTL(arrays);
  chars.forEach((c, i) => {
    c.press.position.y = saved[i].pressY;
    c.press.scale.copy(saved[i].pressS);
    c.root.scale.copy(saved[i].scale);
    c.root.position.y = saved[i].rootY;
  });
  const blob = new Blob([buffer], { type: 'model/stl' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = mode === 1 ? 'jeondu-macaron-clicker-cap.stl' : 'jeondu-macaron-4siblings-caps.stl';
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
async function loadHeadGeometry(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`macaron mesh HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'JBRN') throw new Error('invalid macaron mesh file');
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
    c.press.position.y = REST_Y - TRAVEL * t;
    c.stem.position.y = -TRAVEL * t;
    const sqPos = Math.max(0, t), sqNeg = Math.max(0, -t);
    c.press.scale.set(1 + 0.030 * sqPos - 0.016 * sqNeg, 1 - 0.045 * sqPos + 0.028 * sqNeg, 1 + 0.030 * sqPos - 0.016 * sqNeg);
    c.spring.scale.y = Math.max(0.18, 1 - 0.82 * t);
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
    headGeo = await loadHeadGeometry('./assets/macaron_head.bin');
    surfMesh = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial());
    surfMesh.updateMatrixWorld(true);
    buildAll();
    setMode(1, false);
    onResize();
    loadingEl.classList.add('hide');
    animate();
    setTimeout(showHint, 450);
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
