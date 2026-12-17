import * as THREE from 'three';

// «ရွှေမြန်မာ» — lawless Myanmar open world. One shared world, no missions.
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------- auth
let token = localStorage.getItem('sm_token') || '';
let self = null; // self profile from server
let shopData = { shops: {}, weapons: [], food: {} };

function loginMsg(text, ok) {
  const el = $('loginMsg');
  el.textContent = text || '';
  el.className = ok ? 'ok' : '';
}
const AUTH_ERRORS = {
  invalid_email: 'Gmail လိပ်စာ မှန်မှန်ထည့်ပါ။',
  wait_before_resend: 'ခဏစောင့်ပြီးမှ ကုဒ်အသစ် တောင်းပါ။',
  too_many_codes: 'ကုဒ်တောင်းတာ များသွားပြီ။ နောက်မှ ပြန်ကြိုးစားပါ။',
  code_expired: 'ကုဒ် သက်တမ်းကုန်သွားပြီ။ အသစ်ပြန်တောင်းပါ။',
  wrong_code: 'ကုဒ် မှားနေတယ်။ ပြန်စစ်ပါ။',
  too_many_attempts: 'ကြိုးစားတာ များသွားပြီ။ ကုဒ်အသစ် တောင်းပါ။',
  email_failed: 'Email ပို့လို့ မရဘူး။ နောက်မှ ပြန်ကြိုးစားပါ။',
  rate_limited: 'ခဏစောင့်ပြီးမှ ပြန်ကြိုးစားပါ။',
};

$('sendOtpBtn').addEventListener('click', async () => {
  const email = $('emailInput').value.trim();
  if (!email) { loginMsg('Gmail လိပ်စာ ထည့်ပါ။'); return; }
  $('sendOtpBtn').disabled = true;
  loginMsg('ကုဒ် ပို့နေပါတယ်…', true);
  try {
    const res = await fetch(apiUrl('/api/auth/request-otp'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!data.ok) { loginMsg(AUTH_ERRORS[data.error] || 'တစ်ခုခု မှားသွားတယ်။'); return; }
    $('emailStep').classList.add('hidden');
    $('otpStep').classList.remove('hidden');
    $('otpInput').focus();
    loginMsg(data.devMode
      ? 'ကုဒ်ကို server console မှာ ကြည့်ပါ (SMTP မတပ်ရသေးပါ)။'
      : 'Gmail ထဲကို ကုဒ် ပို့လိုက်ပြီ။', true);
  } catch { loginMsg('ချိတ်ဆက်မှု မရဘူး။'); }
  finally { $('sendOtpBtn').disabled = false; }
});

$('backBtn').addEventListener('click', () => {
  $('otpStep').classList.add('hidden');
  $('emailStep').classList.remove('hidden');
  loginMsg('');
});

async function verifyOtp() {
  const email = $('emailInput').value.trim();
  const code = $('otpInput').value.trim();
  if (code.length !== 6) { loginMsg('ကုဒ် ၆ လုံး ထည့်ပါ။'); return; }
  $('verifyOtpBtn').disabled = true;
  try {
    const res = await fetch(apiUrl('/api/auth/verify-otp'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    });
    const data = await res.json();
    if (!data.ok) { loginMsg(AUTH_ERRORS[data.error] || 'ဝင်လို့ မရဘူး။'); return; }
    token = data.token;
    localStorage.setItem('sm_token', token);
    self = data.profile;
    enterGame();
  } catch { loginMsg('ချိတ်ဆက်မှု မရဘူး။'); }
  finally { $('verifyOtpBtn').disabled = false; }
}
$('verifyOtpBtn').addEventListener('click', verifyOtp);
$('otpInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') verifyOtp(); });
$('emailInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sendOtpBtn').click(); });

// ------------------------------------------------------------- three setup
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setSize(window.innerWidth, window.innerHeight);
// Graphics quality: Low / Medium / High (default Medium for phones).
const QUALITY = {
  low: { pixelRatio: 1, shadows: false, shadowSize: 512 },
  medium: { pixelRatio: 1.5, shadows: true, shadowSize: 1024 },
  high: { pixelRatio: 2, shadows: true, shadowSize: 2048 },
};
let qualityName = localStorage.getItem('sm_quality') || 'medium';
if (!QUALITY[qualityName]) qualityName = 'medium';
function applyQuality() {
  const q = QUALITY[qualityName];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
  renderer.shadowMap.enabled = q.shadows;
  if (typeof sun !== 'undefined') {
    sun.castShadow = q.shadows;
    if (sun.shadow.mapSize.x !== q.shadowSize) {
      sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  scene.traverse((obj) => { if (obj.material) obj.material.needsUpdate = true; });
}
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b5d9);
scene.fog = new THREE.Fog(0x87b5d9, 90, 340);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 700);
camera.position.set(18, 10, 60);
camera.lookAt(0, 3, 0);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6b4a, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d0, 2.4);
sun.position.set(80, 120, 40);
sun.castShadow = true;
sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(sun.target);
const moonLight = new THREE.DirectionalLight(0x8fb4ff, 0);
moonLight.position.set(-60, 100, -40);
scene.add(moonLight);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const colliders = [];
const beacons = []; // {minX,maxX,minZ,maxZ}
function addCollider(cx, cz, w, d) {
  colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
}
const mat = (color, opts = {}) => {
  const { cast, ry, seg, parent, material, ...rest } = opts;
  return new THREE.MeshLambertMaterial({ color, ...rest });
};
function box(w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), opts.material || mat(color, opts));
  mesh.position.set(x, y, z);
  if (opts.ry) mesh.rotation.y = opts.ry;
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = true;
  (opts.parent || scene).add(mesh);
  return mesh;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, opts.seg || 14), opts.material || mat(color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = true;
  (opts.parent || scene).add(mesh);
  return mesh;
}
function cone(r, h, color, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(r, h, opts.seg || 16), opts.material || mat(color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = true;
  (opts.parent || scene).add(mesh);
  return mesh;
}
function signTexture(text, bg = '#7a1f1f', fg = '#ffe9b0') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fg;
  g.font = 'bold 54px system-ui, "Noto Sans Myanmar", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function addSign(text, w, x, y, z, ry = 0, bg, fg) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshBasicMaterial({ map: signTexture(text, bg, fg) }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  scene.add(mesh);
  return mesh;
}
const windowMats = [];
function windowTexture(base, litRatio = 0.45) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let y = 14; y < 240; y += 34) {
    for (let x = 14; x < 240; x += 34) {
      g.fillStyle = Math.random() < litRatio ? '#ffd97a' : '#2c3e50';
      g.fillRect(x, y, 20, 24);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
function buildingMaterial(base) {
  const tex = windowTexture(base);
  const m = new THREE.MeshLambertMaterial({
    map: tex, emissive: 0xffc860, emissiveMap: tex, emissiveIntensity: 0,
  });
  windowMats.push(m);
  return m;
}

// ------------------------------------------------------------ sky & light
const skyUniforms = {
  topColor: { value: new THREE.Color(0x3d7dc4) },
  horizonColor: { value: new THREE.Color(0xcfe8f7) },
  offset: { value: 20 },
  exponent: { value: 0.7 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(620, 24, 14),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 topColor; uniform vec3 horizonColor; uniform float offset; uniform float exponent; varying vec3 vWorld;' +
      'void main(){ float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y; gl_FragColor = vec4(mix(horizonColor, topColor, pow(max(h, 0.0), exponent)), 1.0); }',
  }));
scene.add(sky);
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(26, 24),
  new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false, transparent: true }));
scene.add(sunDisc);
const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(17, 24),
  new THREE.MeshBasicMaterial({ color: 0xe8efff, fog: false, transparent: true }));
scene.add(moonDisc);
const starGeo = new THREE.BufferGeometry();
{
  const pts = [];
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = Math.random() * Math.PI * 0.48 + 0.05;
    pts.push(Math.cos(a) * Math.cos(e) * 580, Math.sin(e) * 580, Math.sin(a) * Math.cos(e) * 580);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
scene.add(new THREE.Points(starGeo, starMat));
// Soft drifting clouds (billboard puffs).
const cloudTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (const [x, y, r] of [[44, 78, 30], [70, 66, 36], [94, 80, 26], [60, 84, 28]]) {
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const clouds = [];
for (let i = 0; i < 26; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
  s.position.set((Math.random() - 0.5) * 700, 95 + Math.random() * 45, (Math.random() - 0.5) * 700);
  const sc = 70 + Math.random() * 80;
  s.scale.set(sc, sc * 0.42, 1);
  scene.add(s); clouds.push(s);
}

// ------------------------------------------------------------------ ground
function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#5d8a48'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = ['#527c3f', '#679751', '#4c7339', '#71a35a'][i % 4];
    g.fillRect(Math.random() * 256, Math.random() * 256, 3, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(90, 90);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 560),
  new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function roadTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#33363d'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#3a3e46' : '#2c2f36';
    g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
  }
  g.fillStyle = '#e8e8e8'; g.fillRect(3, 0, 4, 256); g.fillRect(121, 0, 4, 256);
  g.fillStyle = '#ffd94d';
  for (let y = 8; y < 256; y += 52) g.fillRect(61, y, 6, 30);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const roadTex = roadTexture();
function road(w, l, x, z, ry = 0, y = 0.04) {
  const tex = roadTex.clone();
  tex.needsUpdate = true;
  tex.repeat.set(1, Math.max(1, Math.round(l / 16)));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = ry;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
function sidewalk(w, l, x, z, ry = 0) {
  const mesh = box(w, 0.14, l, 0xb8b0a0, x, 0.07, z, { cast: false });
  mesh.rotation.y = ry;
  return mesh;
}
// Road network
road(15, 470, 0, 0);                    // main avenue (N-S)
road(15, 470, 0, 0, Math.PI / 2);       // cross road (E-W)
road(11, 360, -90, 0); road(11, 360, 90, 0);
road(11, 360, 0, -90, Math.PI / 2); road(11, 360, 0, 120, Math.PI / 2);
sidewalk(3, 300, -9.2, 0); sidewalk(3, 300, 9.2, 0);
sidewalk(300, 3, 0, -9.2); sidewalk(300, 3, 0, 9.2);
// Plaza (spawn)
{
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(24, 40),
    new THREE.MeshStandardMaterial({ color: 0xc9b48c, roughness: 0.9 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.06, 26);
  plaza.receiveShadow = true;
  scene.add(plaza);
  const ring = new THREE.Mesh(new THREE.RingGeometry(21, 24, 40),
    new THREE.MeshStandardMaterial({ color: 0xa8895a, roughness: 0.9 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.07, 26);
  ring.receiveShadow = true;
  scene.add(ring);
  // Golden bell monument in the middle of the plaza.
  cyl(2.6, 3.1, 1.0, 0x9a7b4f, 0, 0.5, 26);
  const bellPts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    bellPts.push(new THREE.Vector2(0.25 + Math.sin(t * Math.PI * 0.62) * 1.55, t * 2.6));
  }
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 24),
    new THREE.MeshStandardMaterial({ color: 0xf2b83b, metalness: 0.55, roughness: 0.3 }));
  bell.position.set(0, 1.0, 26);
  bell.castShadow = true;
  scene.add(bell);
  cone(0.35, 1.1, 0xf2b83b, 0, 4.1, 26, {
    material: new THREE.MeshStandardMaterial({ color: 0xf2b83b, metalness: 0.55, roughness: 0.3 }),
  });
  addCollider(0, 26, 6.4, 6.4);
}

// ---------------------------------------------------------------- pagodas
const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b83b, metalness: 0.55, roughness: 0.32 });
const goldDarkMat = new THREE.MeshStandardMaterial({ color: 0xd99a26, metalness: 0.5, roughness: 0.4 });
function stupa(x, z, scale, material, baseY = 0) {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);
  const pts = [];
  const profile = [[1.0, 0], [1.0, 0.12], [0.92, 0.3], [0.78, 0.52], [0.58, 0.72],
    [0.38, 0.88], [0.22, 1.0], [0.13, 1.12], [0.07, 1.3], [0.02, 1.55]];
  for (const [r, y] of profile) pts.push(new THREE.Vector2(r * 6 * scale, y * 9 * scale));
  const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), material);
  bell.castShadow = true; bell.receiveShadow = true;
  group.add(bell);
  // Hti (umbrella finial): stacked rings + spike.
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry((0.55 - i * 0.1) * scale, (0.62 - i * 0.1) * scale, 0.16 * scale, 18),
      goldDarkMat);
    ring.position.y = (13.4 + i * 0.42) * scale;
    ring.castShadow = true;
    group.add(ring);
  }
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 1.7 * scale, 10), goldMat);
  spike.position.y = 15.9 * scale;
  group.add(spike);
  scene.add(group);
  return group;
}
function buildShwedagon() {
  const cx = -120; const cz = -120;
  // Terraced hill platform (walkable ramp on the south side).
  box(96, 2, 96, 0x8a7a5f, cx, 1, cz, { cast: false });
  box(80, 2, 80, 0x9a8a6b, cx, 3, cz, { cast: false });
  box(64, 2, 64, 0xd8c9a8, cx, 5, cz, { cast: false });
  const ramp = box(16, 0.6, 34, 0xcbb48c, cx, 3, cz + 58);
  ramp.rotation.x = Math.atan2(6, 34);
  // Main golden stupa.
  stupa(cx, cz, 2.15, goldMat, 6);
  addCollider(cx, cz, 27, 27);
  // Ring of small stupas + prayer halls.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 26;
    const sz = cz + Math.sin(a) * 26;
    stupa(sx, sz, 0.42, i % 3 === 0 ? goldMat : mat(0xe8ddc4), 6);
    addCollider(sx, sz, 5.4, 5.4);
  }
  for (const [hx, hz, ry] of [[cx - 24, cz + 18, 0.6], [cx + 24, cz + 18, -0.6], [cx, cz - 27, 0]]) {
    box(12, 5, 8, 0xf3e5c3, hx, 8.5, hz, { ry });
    const roof = cone(8.6, 4.2, 0x8a3324, hx, 13.1, hz, { seg: 4 });
    roof.rotation.y = Math.PI / 4 + ry;
    roof.scale.z = 0.72;
    addCollider(hx, hz, 12, 8);
  }
  addSign('ရွှေတိဂုံစေတီတော်', 22, cx, 9, cz + 33.5, 0, '#6d4c00', '#ffe9b0');
}
buildShwedagon();

function buildBagan() {
  const brick = new THREE.MeshStandardMaterial({ color: 0xa85f3d, roughness: 0.95 });
  const brickDark = new THREE.MeshStandardMaterial({ color: 0x8f4f30, roughness: 0.95 });
  const spots = [
    [135, 135, 1.5], [108, 118, 0.9], [162, 112, 1.05], [118, 158, 0.8],
    [158, 160, 0.95], [92, 142, 0.65], [180, 140, 0.7], [140, 92, 0.6],
  ];
  for (const [x, z, s] of spots) {
    box(15 * s, 3 * s, 15 * s, 0x9a5a38, x, 1.5 * s, z, { material: brickDark });
    stupa(x, z, s, brick, 3 * s);
    addCollider(x, z, 13 * s, 13 * s);
  }
  // Temple with tiered roof.
  box(20, 9, 20, 0xa85f3d, 105, 4.5, 175, { material: brick });
  box(15, 6, 15, 0x9a5a38, 105, 12, 175, { material: brickDark });
  cone(7, 9, 0x8f4f30, 105, 19.5, 175, { material: brickDark, seg: 4 }).rotation.y = Math.PI / 4;
  addCollider(105, 175, 20, 20);
  addSign('ပုဂံဘုရားများ', 18, 135, 7, 104, Math.PI, '#5d3418', '#ffe9b0');
}
buildBagan();

// ------------------------------------------------------------- shop street
function shopfrontTexture(wall, awning) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  // Upper windows
  for (let x = 22; x < 230; x += 52) {
    g.fillStyle = '#2c3e50'; g.fillRect(x, 26, 34, 46);
    g.fillStyle = 'rgba(255,217,122,.85)'; g.fillRect(x + 3, 29, 13, 40);
  }
  // Awning stripes
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = (x / 32) % 2 ? awning : '#f5f0e6';
    g.fillRect(x, 104, 32, 26);
  }
  // Glass shopfront + door
  g.fillStyle = '#1d2b38'; g.fillRect(14, 138, 150, 104);
  g.fillStyle = 'rgba(160,210,240,.55)';
  g.fillRect(20, 144, 64, 92); g.fillRect(92, 144, 64, 92);
  g.fillStyle = '#5d4037'; g.fillRect(182, 138, 58, 104);
  g.fillStyle = '#ffd97a'; g.beginPath(); g.arc(196, 192, 5, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const SHOP_DEFS = [
  { x: 20, z: -54, name: 'လက်ဖက်ရည်ဆိုင်', wall: '#f2d492', awning: '#c0392b', h: 11 },
  { x: 20, z: -30, name: 'လက်နက်ဆိုင်', wall: '#d9d9d9', awning: '#2c3e50', h: 10, special: 'weapon' },
  { x: 20, z: -8, name: 'မုန့်ဆိုင်', wall: '#f7c8d8', awning: '#e84393', h: 9, special: 'snack' },
  { x: 20, z: 14, name: 'ဖုန်းဆိုင်', wall: '#b8d8f0', awning: '#2471a3', h: 12 },
  { x: 20, z: 36, name: 'ဆေးဆိုင်', wall: '#c8ecd8', awning: '#1e8449', h: 10 },
  { x: 20, z: 58, name: 'အဝတ်ဆိုင်', wall: '#e8d8f5', awning: '#7d3c98', h: 11 },
  { x: -20, z: -62, name: 'ကုန်စုံဆိုင်', wall: '#f5e0b8', awning: '#b9770e', h: 10 },
  { x: -20, z: 18, name: 'စားသောက်ဆိုင်', wall: '#f8d0b0', awning: '#ca6f1e', h: 10 },
  { x: -20, z: 40, name: 'လျှပ်စစ်ဆိုင်', wall: '#d5dbdb', awning: '#616a6b', h: 12 },
  { x: -20, z: 62, name: 'စာအုပ်ဆိုင်', wall: '#f9e79f', awning: '#935116', h: 9 },
];
for (const shop of SHOP_DEFS) {
  const facing = shop.x > 0 ? -Math.PI / 2 : Math.PI / 2; // face the avenue
  const front = new THREE.MeshStandardMaterial({
    map: shopfrontTexture(shop.wall, shop.awning), roughness: 0.85,
    emissive: 0xffd9a0, emissiveIntensity: 0,
  });
  windowMats.push(front);
  const side = mat(new THREE.Color(shop.wall).multiplyScalar(0.92).getHex());
  const roofM = mat(0x6e5540);
  const mats = shop.x > 0
    ? [side, front, roofM, roofM, side, side]
    : [front, side, roofM, roofM, side, side];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(12, shop.h, 18), mats);
  mesh.position.set(shop.x, shop.h / 2, shop.z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  box(13, 0.5, 19, 0x7a5c40, shop.x, shop.h + 0.25, shop.z);
  addCollider(shop.x, shop.z, 12, 18);
  addSign(shop.name, 11, shop.x + (shop.x > 0 ? -6.2 : 6.2), shop.h - 1.4, shop.z,
    facing, shop.special ? '#4a2c00' : '#7a1f1f');
  if (shop.special) {
    // Glowing marker so players can find interactive shops.
    const beacon = cyl(0.16, 0.16, 9, 0xffd94d, shop.x + (shop.x > 0 ? -8 : 8), 4.5, shop.z, {
      material: new THREE.MeshBasicMaterial({ color: 0xffd94d, transparent: true, opacity: 0.55 }),
      cast: false,
    });
    beacons.push(beacon);
  }
}

// -------------------------------------------------------------- apartments
function apartment(x, z, w, d, h, base) {
  const m = buildingMaterial(base);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  box(w + 1, 0.7, d + 1, 0x5d4a38, x, h + 0.35, z);
  // Water tank + antenna on the roof.
  cyl(1.6, 1.6, 2.2, 0x34495e, x + w / 4, h + 1.8, z);
  cyl(0.06, 0.06, 5, 0x222222, x - w / 4, h + 3.2, z, { cast: false });
  addCollider(x, z, w, d);
}
apartment(72, -78, 24, 20, 42, '#cbb59a');
apartment(102, -58, 20, 18, 34, '#b8c4cc');
apartment(58, -112, 22, 20, 30, '#d8c2a8');
apartment(-78, -18, 22, 20, 36, '#c4b49a');
apartment(-102, 14, 20, 18, 28, '#b0bec5');
apartment(66, 96, 24, 20, 38, '#d0bda0');
apartment(-64, 118, 22, 20, 32, '#c9b8a6');
apartment(120, 40, 20, 18, 26, '#bfc9c2');
for (let i = 0; i < 16; i++) {
  const x = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 130);
  const z = (Math.random() - 0.5) * 330;
  if (Math.abs(x) < 42 || Math.abs(z) < 30 || Math.hypot(x + 120, z + 120) < 70 ||
      Math.hypot(x - 135, z - 135) < 75 || Math.hypot(x - 150, z + 150) < 80) continue;
  apartment(x, z, 16 + Math.random() * 10, 16 + Math.random() * 8,
    16 + Math.random() * 26, ['#cbb59a', '#b8c4cc', '#d8c2a8', '#c4b49a'][i % 4]);
}

// ------------------------------------------------------------------ cinema
function buildCinema() {
  const cx = -34; const cz = -47; // enterable; just a place, no protection
  const wall = mat(0x3b2d5c);
  const trim = mat(0xf0a500);
  // Back + side walls, front wall with a wide doorway gap facing east.
  box(2, 13, 24, 0, cx - 12, 6.5, cz, { material: wall });
  box(24, 13, 2, 0, cx, 6.5, cz - 12, { material: wall });
  box(24, 13, 2, 0, cx, 6.5, cz + 12, { material: wall });
  box(2, 13, 8, 0, cx + 12, 6.5, cz - 8, { material: wall });
  box(2, 13, 8, 0, cx + 12, 6.5, cz + 8, { material: wall });
  box(2, 4, 8, 0, cx + 12, 11, cz, { material: wall }); // lintel over door
  box(26, 1, 26, 0, cx, 13.5, cz, { material: mat(0x2a2044) });
  box(26, 1.4, 2.4, 0, cx, 12.6, cz - 12, { material: trim });
  box(26, 1.4, 2.4, 0, cx, 12.6, cz + 12, { material: trim });
  addCollider(cx - 12, cz, 2, 24);
  addCollider(cx, cz - 12, 24, 2);
  addCollider(cx, cz + 12, 24, 2);
  addCollider(cx + 12, cz - 8, 2, 8);
  addCollider(cx + 12, cz + 8, 2, 8);
  addSign('🎬 ရုပ်ရှင်ရုံ', 17, cx + 13.4, 10.6, cz, Math.PI / 2, '#2a1052', '#ffd94d');
  // Marquee bulbs.
  for (let i = 0; i < 9; i++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
    bulb.position.set(cx + 13.2, 8.9, cz - 6.4 + i * 1.6);
    scene.add(bulb);
  }
  // Interior: glowing screen, stage, seat rows, aisle lights.
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(15, 7),
    new THREE.MeshBasicMaterial({ color: 0xbfe3ff }));
  screen.position.set(cx - 10.8, 5.6, cz);
  screen.rotation.y = Math.PI / 2;
  scene.add(screen);
  windowMats.push(screen.material);
  box(3, 1, 17, 0x4a3566, cx - 9.5, 0.5, cz, { cast: false });
  for (let row = 0; row < 4; row++) {
    for (let seat = 0; seat < 7; seat++) {
      if (seat === 3) continue; // aisle
      const sx = cx - 4 + row * 3.4;
      const sz = cz - 7.5 + seat * 2.5;
      box(1.5, 0.55, 1.7, 0x8e2434, sx, 0.75, sz, { cast: false });
      box(0.4, 1.15, 1.7, 0xa5283c, sx + 0.75, 1.15, sz, { cast: false });
    }
  }
  const cinemaLight = new THREE.PointLight(0x9fd0ff, 0, 34);
  cinemaLight.position.set(cx - 4, 7, cz);
  scene.add(cinemaLight);
  return cinemaLight;
}
const cinemaLight = buildCinema();

// ------------------------------------------------------------------ market
function buildMarket() {
  const cx = -36; const cz = 42;
  addSign('ဈေး', 13, cx, 8.6, cz - 15, 0, '#14532d', '#d9f99d');
  const canopyColors = [0xe74c3c, 0x2471a3, 0x1e8449, 0xf39c12, 0x7d3c98, 0xca6f1e];
  const goodsColors = [0xffb84d, 0x7ed957, 0xff6b81, 0xffd93d, 0x6bcbef, 0xff9f45];
  let n = 0;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = cx - 15 + col * 10;
      const z = cz - 10 + row * 10;
      // Stall table + goods piles + striped canopy on poles.
      box(6.4, 0.35, 3.6, 0x8a6a45, x, 1.15, z);
      box(6, 1, 3.2, 0x6e5540, x, 0.55, z, { cast: false });
      for (let g = 0; g < 5; g++) {
        const pile = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8),
          mat(goodsColors[(n + g) % goodsColors.length]));
        pile.position.set(x - 2.3 + g * 1.15, 1.55, z + (g % 2 ? 0.7 : -0.7));
        pile.scale.y = 0.62;
        pile.castShadow = true;
        scene.add(pile);
      }
      for (const [px, pz] of [[-3, -1.7], [3, -1.7], [-3, 1.7], [3, 1.7]]) {
        cyl(0.07, 0.07, 3.4, 0x5d4a38, x + px, 1.7, z + pz, { cast: false });
      }
      const canopy = box(7.2, 0.18, 4.6, canopyColors[n % canopyColors.length], x, 3.55, z);
      canopy.rotation.z = 0.07;
      addCollider(x, z, 6.4, 3.6);
      n++;
    }
  }
  const beacon = cyl(0.16, 0.16, 10, 0x7ed957, cx, 5, cz, {
    material: new THREE.MeshBasicMaterial({ color: 0x7ed957, transparent: true, opacity: 0.5 }),
    cast: false,
  });
  beacons.push(beacon);
}
buildMarket();

// ------------------------------------------------------------- bus terminal
const movingVehicles = [];
function makeVehicle(kind, color) {
  const group = new THREE.Group();
  const isBus = kind === 'bus';
  const L = isBus ? 11 : 4.6;
  const W = isBus ? 2.7 : 2;
  const H = isBus ? 3 : 1.25;
  const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), bodyMat);
  body.position.y = H / 2 + 0.45;
  body.castShadow = true;
  group.add(body);
  const glass = new THREE.MeshStandardMaterial({ color: 0x18242e, metalness: 0.6, roughness: 0.18 });
  if (isBus) {
    const windows = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 1.05, L - 1.4), glass);
    windows.position.y = H - 0.15;
    group.add(windows);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.4, L - 0.4),
      new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.5 }));
    stripe.position.y = 1.15;
    group.add(stripe);
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.25, 0.72, L * 0.52), glass);
    cabin.position.set(0, H + 0.72, -0.25);
    cabin.castShadow = true;
    group.add(cabin);
  }
  const wheelGeo = new THREE.CylinderGeometry(isBus ? 0.52 : 0.36, isBus ? 0.52 : 0.36, 0.3, 14);
  const wheelMat = mat(0x16181c);
  const wheels = [];
  for (const [wx, wz] of [[-W / 2, L / 2 - 1.1], [W / 2, L / 2 - 1.1], [-W / 2, -L / 2 + 1.1], [W / 2, -L / 2 + 1.1]]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, isBus ? 0.52 : 0.36, wz);
    group.add(wheel);
    wheels.push(wheel);
  }
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0 });
  for (const lx of [-W / 2 + 0.35, W / 2 - 0.35]) {
    const head = new THREE.Mesh(new THREE.CircleGeometry(0.17, 10), lightMat);
    head.position.set(lx, 0.95, L / 2 + 0.02);
    group.add(head);
    const tail = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    tail.position.set(lx, 0.95, -L / 2 - 0.02);
    tail.rotation.y = Math.PI;
    group.add(tail);
  }
  group.userData.wheels = wheels;
  group.userData.headlightMat = lightMat;
  scene.add(group);
  return group;
}
function buildBusTerminal() {
  const cx = -110; const cz = 85;
  box(64, 0.25, 44, 0x9a958c, cx, 0.12, cz, { cast: false });
  const roof = box(56, 1, 30, 0x2471a3, cx, 11, cz);
  roof.rotation.z = 0.03;
  for (let i = 0; i < 6; i++) {
    cyl(0.45, 0.45, 11, 0xd5dbdb, cx - 25 + i * 10, 5.5, cz - 13);
    cyl(0.45, 0.45, 11, 0xd5dbdb, cx - 25 + i * 10, 5.5, cz + 13);
  }
  box(30, 7, 10, 0xe8e0cc, cx, 3.5, cz - 20, { material: buildingMaterial('#e8e0cc') });
  addCollider(cx, cz - 20, 30, 10);
  addSign('ကားဂိတ်ကြီး', 24, cx, 9.2, cz + 15.6, 0, '#123a5c', '#ffffff');
  const busColors = [0x2471a3, 0x1e8449, 0xf39c12, 0x8e44ad, 0xc0392b];
  for (let i = 0; i < 5; i++) {
    const bus = makeVehicle('bus', busColors[i]);
    bus.position.set(cx - 22 + i * 11, 0, cz + 2);
    bus.rotation.y = 0;
    addCollider(cx - 22 + i * 11, cz + 2, 3.2, 11.4);
  }
}
buildBusTerminal();

// ------------------------------------------------------------------ airport
let plane;
function buildAirport() {
  const cx = 150; const cz = -150;
  // Runway with markings.
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(190, 24),
    new THREE.MeshStandardMaterial({ color: 0x2e3138, roughness: 0.95 }));
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(cx, 0.05, cz - 26);
  runway.receiveShadow = true;
  scene.add(runway);
  for (let i = 0; i < 16; i++) {
    box(6, 0.06, 0.8, 0xffffff, cx - 84 + i * 11.2, 0.09, cz - 26, { cast: false });
  }
  box(190, 0.06, 0.7, 0xffd94d, cx, 0.09, cz - 37.4, { cast: false });
  box(190, 0.06, 0.7, 0xffd94d, cx, 0.09, cz - 14.6, { cast: false });
  // Terminal with glass front.
  const terminalMat = new THREE.MeshStandardMaterial({
    color: 0xdfe9f2, metalness: 0.25, roughness: 0.35,
    emissive: 0xbfd9ff, emissiveIntensity: 0,
  });
  windowMats.push(terminalMat);
  box(52, 11, 20, 0, cx - 6, 5.5, cz + 8, { material: terminalMat });
  box(56, 1.2, 24, 0x34495e, cx - 6, 11.6, cz + 8);
  addCollider(cx - 6, cz + 8, 52, 20);
  addSign('✈️ လေယာဉ်ကွင်း', 26, cx - 6, 9.4, cz + 18.4, 0, '#123a5c', '#ffffff');
  // Control tower.
  cyl(2.2, 3, 24, 0xe8e0cc, cx - 42, 12, cz + 6);
  cyl(5, 4, 4.5, 0x1d2b38, cx - 42, 26, cz + 6, {
    material: new THREE.MeshStandardMaterial({ color: 0x1d2b38, metalness: 0.5, roughness: 0.2 }),
  });
  cone(5.6, 2.4, 0xc0392b, cx - 42, 29.6, cz + 6);
  addCollider(cx - 42, cz + 6, 6.4, 6.4);
  // Plane (animated takeoff / circuit / landing).
  plane = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, metalness: 0.35, roughness: 0.3 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 24, 18), white);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.castShadow = true;
  plane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 12), white);
  nose.position.x = 12; nose.scale.x = 1.5;
  plane.add(nose);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.73, 1.73, 19, 18, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x1a7a4a, metalness: 0.3, roughness: 0.4 }));
  stripe.rotation.z = Math.PI / 2;
  stripe.position.y = 0.55;
  plane.add(stripe);
  const wing = box(5.5, 0.28, 26, 0xdfe6ee, -0.5, -0.5, 0, { parent: plane });
  wing.rotation.x = 0.04;
  box(3.4, 5.4, 0.3, 0x1a7a4a, -11.6, 2.8, 0, { parent: plane });
  box(3, 0.24, 10, 0xdfe6ee, -11.6, 0.7, 0, { parent: plane });
  for (const ez of [-6.5, 6.5]) {
    const engine = cyl(0.95, 0.95, 3.4, 0x8a97a5, 0.6, -1.5, ez, { parent: plane });
    engine.rotation.z = Math.PI / 2;
  }
  plane.position.set(cx - 70, 2.2, cz - 26);
  scene.add(plane);
}
buildAirport();

// ------------------------------------------------------------------ flyover
function buildFlyover() {
  const deckY = 7;
  const deck = box(150, 1, 13, 0x4a4f58, 0, deckY, 70);
  deck.receiveShadow = true;
  const deckRoad = road(12.4, 150, 0, 70, Math.PI / 2, deckY + 0.56);
  deckRoad.rotation.z = Math.PI / 2;
  for (const side of [-6.4, 6.4]) {
    box(150, 1.1, 0.5, 0xb8c0c8, 0, deckY + 1, 70 + side, { cast: false });
  }
  for (let x = -66; x <= 66; x += 16.5) {
    if (Math.abs(x) < 11) continue; // keep the avenue clear underneath
    cyl(1.1, 1.3, deckY, 0x9aa2ac, x, deckY / 2, 70);
    addCollider(x, 70, 2.6, 2.6);
  }
  for (const dir of [-1, 1]) {
    const ramp = box(36, 0.9, 13, 0x4a4f58, dir * 92, deckY / 2, 70);
    ramp.rotation.z = -dir * Math.atan2(deckY, 36);
    box(36, 1, 0.5, 0xb8c0c8, dir * 92, deckY / 2 + 0.9, 70 - 6.4, { cast: false })
      .rotation.z = -dir * Math.atan2(deckY, 36);
    box(36, 1, 0.5, 0xb8c0c8, dir * 92, deckY / 2 + 0.9, 70 + 6.4, { cast: false })
      .rotation.z = -dir * Math.atan2(deckY, 36);
  }
  addSign('ကုန်းကျော်တံတား', 20, 0, deckY + 3.4, 63.2, Math.PI, '#333a44', '#ffffff');
}
buildFlyover();
function groundHeightAt(x, z, currentY) {
  let h = 0;
  // Pagoda terraces + south ramp.
  if (x > -168 && x < -72 && z > -168 && z < -72) h = Math.max(h, 6);
  if (x > -128 && x < -112 && z >= -72 && z < -38) {
    h = Math.max(h, 6 * (1 - (z + 72) / 34));
  }
  // Flyover deck + ramps (only when approaching from ramp/deck level).
  if (z > 63.5 && z < 76.5) {
    let deckH = 0;
    if (x >= -75 && x <= 75) deckH = 7.55;
    else if (x > -110 && x < -75) deckH = 7.55 * (x + 110) / 35;
    else if (x > 75 && x < 110) deckH = 7.55 * (110 - x) / 35;
    if (deckH > 0 && currentY >= deckH - 2.2) h = Math.max(h, deckH);
  }
  return h;
}

// --------------------------------------------------------------- river/jetty
let boat;
function buildRiver() {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(560, 90),
    new THREE.MeshStandardMaterial({ color: 0x1d6f8e, metalness: 0.35, roughness: 0.25,
      transparent: true, opacity: 0.92 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.18, 238);
  scene.add(water);
  box(560, 1.6, 4, 0x8a7a5f, 0, 0.8, 194, { cast: false });
  // Jetty planks + posts.
  box(7, 0.4, 30, 0x8a6a45, 0, 1.1, 206);
  for (let i = 0; i < 5; i++) {
    cyl(0.22, 0.22, 2.4, 0x5d4a38, -3, 0.4, 194 + i * 6, { cast: false });
    cyl(0.22, 0.22, 2.4, 0x5d4a38, 3, 0.4, 194 + i * 6, { cast: false });
  }
  addSign('မြစ်ကမ်းဆိပ်', 15, 0, 5.4, 192, Math.PI, '#0d4d66', '#ffffff');
  boat = new THREE.Group();
  const hull = box(4.2, 1.6, 13, 0x7a4a28, 0, 0.8, 0, { parent: boat });
  hull.scale.x = 1;
  box(3.4, 1.8, 6, 0xf3e5c3, 0, 2.4, -1, { parent: boat });
  cone(3.4, 1.6, 0xc0392b, 0, 4.1, -1, { parent: boat, seg: 4 }).rotation.y = Math.PI / 4;
  cyl(0.12, 0.12, 6, 0x5d4a38, 0, 4, 4.4, { parent: boat });
  boat.position.set(14, 0.25, 216);
  scene.add(boat);
}
buildRiver();

// --------------------------------------------------------- trees and lamps
const lampGlowMat = new THREE.SpriteMaterial({
  map: cloudTex, color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false,
});
function scatterTreesAndLamps() {
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 240 && guard++ < 4000) {
    const x = (Math.random() - 0.5) * 460;
    const z = (Math.random() - 0.5) * 430 - 5;
    if (Math.abs(x) < 15 || Math.abs(z) < 15 || Math.abs(Math.abs(x) - 90) < 10 ||
        Math.abs(z + 90) < 10 || Math.abs(z - 120) < 10 || Math.abs(z - 70) < 12) continue;
    if (Math.hypot(x + 120, z + 120) < 58 || Math.hypot(x - 135, z - 135) < 68 ||
        Math.hypot(x - 150, z + 150) < 85 || Math.hypot(x + 110, z - 85) < 42 ||
        Math.hypot(x + 34, z + 47) < 24 || Math.hypot(x + 36, z - 42) < 30 ||
        Math.hypot(x, z - 26) < 28 || z > 188) continue;
    if (colliders.some((c) => x > c.minX - 3 && x < c.maxX + 3 && z > c.minZ - 3 && z < c.maxZ + 3)) continue;
    treeSpots.push([x, z, 0.8 + Math.random() * 0.7]);
  }
  const dummy = new THREE.Object3D();
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.34, 2.6, 7), mat(0x6e4f30), treeSpots.length);
  const foliageMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.9, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), treeSpots.length * 2);
  trunkMesh.castShadow = true;
  foliageMesh.castShadow = true;
  const greens = [new THREE.Color(0x2e7d32), new THREE.Color(0x43a047),
    new THREE.Color(0x1b5e20), new THREE.Color(0x66bb6a), new THREE.Color(0x558b2f)];
  treeSpots.forEach(([x, z, s], i) => {
    dummy.position.set(x, 1.3 * s, z);
    dummy.scale.setScalar(s);
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, (2.6 + 1.5) * s, z);
    dummy.updateMatrix();
    foliageMesh.setMatrixAt(i * 2, dummy.matrix);
    foliageMesh.setColorAt(i * 2, greens[i % greens.length]);
    dummy.position.set(x + 0.9 * s, (2.6 + 2.3) * s, z + 0.4 * s);
    dummy.scale.setScalar(s * 0.68);
    dummy.updateMatrix();
    foliageMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
    foliageMesh.setColorAt(i * 2 + 1, greens[(i + 2) % greens.length]);
    addCollider(x, z, 0.9, 0.9);
  });
  scene.add(trunkMesh);
  scene.add(foliageMesh);

  const lampSpots = [];
  for (let z = -180; z <= 180; z += 30) { lampSpots.push([-9.5, z]); lampSpots.push([9.5, z + 15]); }
  for (let x = -180; x <= 180; x += 30) { lampSpots.push([x, -9.5]); lampSpots.push([x + 15, 9.5]); }
  for (let x = -60; x <= 60; x += 24) lampSpots.push([x, 63.6, 7.55]);
  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.12, 6.4, 6), mat(0x37474f), lampSpots.length);
  const headMat = new THREE.MeshBasicMaterial({ color: 0x8a8f96 });
  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 10, 8), headMat, lampSpots.length);
  lampSpots.forEach(([x, z, y = 0], i) => {
    dummy.position.set(x, y + 3.2, z);
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 6.55, z);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);
    const glow = new THREE.Sprite(lampGlowMat);
    glow.position.set(x, y + 6.55, z);
    glow.scale.set(5.5, 5.5, 1);
    scene.add(glow);
  });
  scene.add(poleMesh);
  scene.add(headMesh);
  return headMat;
}
const lampHeadMat = scatterTreesAndLamps();

// ------------------------------------------------------------------ traffic
const traffic = [];
function addTraffic(kind, color, lane, axis, speed, offset, y = 0) {
  const vehicle = makeVehicle(kind, color);
  traffic.push({ vehicle, lane, axis, speed, t: offset, y });
}
const carColors = [0xe74c3c, 0x3498db, 0xf1c40f, 0xecf0f1, 0x2ecc71, 0x9b59b6, 0xe67e22, 0x95a5a6];
for (let i = 0; i < 7; i++) addTraffic('car', carColors[i % 8], 3.6, 'z', 11 + i, i * 57);
for (let i = 0; i < 7; i++) addTraffic('car', carColors[(i + 3) % 8], -3.6, 'z', -(10 + i), i * 63);
for (let i = 0; i < 5; i++) addTraffic('car', carColors[(i + 5) % 8], 3.6, 'x', 12 + i, i * 79);
for (let i = 0; i < 5; i++) addTraffic('car', carColors[(i + 1) % 8], -3.6, 'x', -(11 + i), i * 71);
addTraffic('bus', 0x2471a3, 4, 'z', 9, 30);
addTraffic('bus', 0x1e8449, -4, 'z', -9, 190);
addTraffic('bus', 0xf39c12, 4, 'x', 9, 120);
addTraffic('car', 0xe74c3c, 67, 'flyover', 15, 0, 7.55);
addTraffic('car', 0x3498db, 73, 'flyover', -15, 90, 7.55);
addTraffic('car', 0xf1c40f, 67, 'flyover', 15, 150, 7.55);
function updateTraffic(dt, nightFactor) {
  for (const item of traffic) {
    item.t += item.speed * dt;
    const span = item.axis === 'flyover' ? 210 : 430;
    let pos = ((item.t % span) + span) % span - span / 2;
    const v = item.vehicle;
    if (item.axis === 'z') {
      v.position.set(item.lane, 0, pos);
      v.rotation.y = item.speed > 0 ? 0 : Math.PI;
    } else if (item.axis === 'x') {
      v.position.set(pos, 0, item.lane);
      v.rotation.y = item.speed > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      v.position.set(pos, item.y, item.lane);
      v.rotation.y = item.speed > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    for (const wheel of v.userData.wheels) wheel.rotation.x += item.speed * dt * 1.8;
    v.userData.headlightMat.color.setHex(nightFactor > 0.4 ? 0xfff6c0 : 0xd8d8c8);
  }
  // Plane: takeoff, circuit, landing loop (60s).
  const t = (performance.now() / 1000) % 60;
  const cx = 150; const cz = -176;
  if (t < 12) { // takeoff roll + climb
    const k = t / 12;
    plane.position.set(cx - 80 + k * 175, 2.2 + Math.max(0, k - 0.55) * 95, cz);
    plane.rotation.set(0, 0, Math.max(0, k - 0.55) * 0.32);
  } else if (t < 42) { // circuit
    const a = ((t - 12) / 30) * Math.PI * 2;
    plane.position.set(cx + Math.cos(a) * 150, 46 + Math.sin(a * 2) * 4, cz + Math.sin(a) * 105);
    plane.rotation.set(0, -a - Math.PI / 2 + Math.PI, 0.18);
    plane.rotation.order = 'YXZ';
    plane.rotation.z = 0.22;
  } else if (t < 54) { // approach + landing
    const k = (t - 42) / 12;
    plane.position.set(cx + 95 - k * 175, 2.2 + (1 - k) * (1 - k) * 44, cz);
    plane.rotation.set(0, Math.PI, -(1 - k) * 0.1);
  } else { // taxi / wait
    plane.position.set(cx - 80, 2.2, cz);
    plane.rotation.set(0, 0, 0);
  }
  if (boat) {
    boat.position.x = 14 + Math.sin(performance.now() / 9000) * 55;
    boat.position.y = 0.25 + Math.sin(performance.now() / 700) * 0.14;
    boat.rotation.y = Math.cos(performance.now() / 9000) > 0 ? Math.PI / 2 : -Math.PI / 2;
    boat.rotation.z = Math.sin(performance.now() / 900) * 0.03;
  }
  for (const cloud of clouds) {
    cloud.position.x += dt * 1.6;
    if (cloud.position.x > 380) cloud.position.x = -380;
  }
}

// ------------------------------------------------------------ hero models
function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function longyiTexture(base, stripe) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  g.fillStyle = stripe;
  for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 5, 128);
  for (let y = 0; y < 128; y += 16) { g.globalAlpha = 0.35; g.fillRect(0, y, 128, 3); }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1.4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const SKIN_TONES = [0xf2c49b, 0xe8b088, 0xd69a6b, 0xbf7f52, 0xa96a42];
const SHIRT_COLORS = [0xffffff, 0x2e86de, 0xe74c3c, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085, 0x34495e];
const LONGYI_PAIRS = [
  ['#14532d', '#d9f99d'], ['#1e3a5f', '#93c5fd'], ['#6d1f2c', '#fda4af'],
  ['#4a2c6d', '#c4b5fd'], ['#7c4a12', '#fcd34d'], ['#134e4a', '#5eead4'],
];
function makeWeaponMesh(tier) {
  const group = new THREE.Group();
  if (tier === 1) { // stick
    const stick = cyl(0.035, 0.045, 0.95, 0x8a6a45, 0, 0.42, 0, { parent: group });
    stick.rotation.x = 0.25;
  } else if (tier === 2) { // knife
    cyl(0.035, 0.035, 0.24, 0x4a2f1d, 0, 0.1, 0, { parent: group });
    const blade = box(0.025, 0.52, 0.1, 0xd7dee6, 0, 0.46, 0, {
      parent: group,
      material: new THREE.MeshStandardMaterial({ color: 0xd7dee6, metalness: 0.85, roughness: 0.22 }),
    });
    blade.rotation.x = 0.1;
  } else if (tier === 3) { // gun
    box(0.09, 0.16, 0.52, 0x22262c, 0, 0.16, 0.16, { parent: group });
    box(0.08, 0.3, 0.12, 0x2e333b, 0, -0.05, -0.02, { parent: group });
    cyl(0.035, 0.035, 0.3, 0x16181c, 0, 0.2, 0.52, { parent: group }).rotation.x = Math.PI / 2;
  }
  return group;
}
function makeHero(accountId) {
  const h = hashCode(accountId || 'player');
  const skin = new THREE.MeshStandardMaterial({ color: SKIN_TONES[h % SKIN_TONES.length], roughness: 0.65 });
  const shirt = new THREE.MeshStandardMaterial({ color: SHIRT_COLORS[(h >> 3) % SHIRT_COLORS.length], roughness: 0.8 });
  const [longyiBase, longyiStripe] = LONGYI_PAIRS[(h >> 5) % LONGYI_PAIRS.length];
  const longyi = new THREE.MeshStandardMaterial({ map: longyiTexture(longyiBase, longyiStripe), roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: [0x14100e, 0x241a14, 0x0d0d0d][h % 3], roughness: 0.85 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Blob shadow (helps grounding even with shadow maps off).
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  root.add(blob);
  // Legs + sandals (visible below the longyi).
  const legL = new THREE.Group(); legL.position.set(-0.16, 0.82, 0); body.add(legL);
  const legR = new THREE.Group(); legR.position.set(0.16, 0.82, 0); body.add(legR);
  for (const leg of [legL, legR]) {
    const shin = cyl(0.085, 0.07, 0.72, 0, 0, -0.4, 0, { parent: leg, material: skin });
    shin.castShadow = true;
    box(0.17, 0.07, 0.34, 0x6e4f30, 0, -0.79, 0.07, { parent: leg });
  }
  // Longyi skirt with waist fold.
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.42, 0.88, 20, 1, true), longyi);
  skirt.position.y = 0.86;
  skirt.castShadow = true;
  body.add(skirt);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.16, 20), longyi);
  waist.position.y = 1.32;
  body.add(waist);
  const fold = box(0.2, 0.62, 0.05, 0, 0.1, 1.02, 0.34, { parent: body, material: longyi });
  fold.rotation.x = 0.08;
  // Torso (tapered shirt) + collar.
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.62, 16), shirt);
  torso.position.y = 1.62;
  torso.scale.z = 0.78;
  torso.castShadow = true;
  body.add(torso);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), shirt);
  chest.position.y = 1.88;
  chest.scale.set(1.12, 0.72, 0.8);
  chest.castShadow = true;
  body.add(chest);
  cyl(0.13, 0.15, 0.12, 0, 0, 1.98, 0, { parent: body, material: shirt });
  // Arms: shoulder pivot -> upper arm -> elbow -> forearm + hand.
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.34 * side, 1.86, 0);
    body.add(shoulder);
    const sleeve = cyl(0.11, 0.095, 0.3, 0, 0.03 * side, -0.13, 0, { parent: shoulder, material: shirt });
    sleeve.rotation.z = side * 0.16;
    const upper = cyl(0.075, 0.065, 0.34, 0, 0.06 * side, -0.4, 0, { parent: shoulder, material: skin });
    upper.rotation.z = side * 0.16;
    const elbow = new THREE.Group();
    elbow.position.set(0.09 * side, -0.56, 0);
    shoulder.add(elbow);
    cyl(0.06, 0.052, 0.34, 0, 0, -0.16, 0, { parent: elbow, material: skin });
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skin);
    hand.position.y = -0.38;
    hand.castShadow = true;
    elbow.add(hand);
    const weaponHolder = new THREE.Group();
    weaponHolder.position.y = -0.4;
    elbow.add(weaponHolder);
    return { shoulder, elbow, weaponHolder };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  // Neck + head with face.
  cyl(0.09, 0.1, 0.16, 0, 0, 2.06, 0, { parent: body, material: skin });
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.3;
  body.add(headGroup);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.235, 24, 18), skin);
  head.scale.set(0.92, 1.08, 0.98);
  head.castShadow = true;
  headGroup.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), skin);
  jaw.position.set(0, -0.13, 0.045);
  jaw.scale.set(0.9, 0.75, 0.9);
  headGroup.add(jaw);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x17110d }));
    eye.position.set(0.082 * side, 0.035, 0.205);
    headGroup.add(eye);
    const brow = box(0.085, 0.018, 0.02, 0x241a14, 0.082 * side, 0.105, 0.21,
      { parent: headGroup, cast: false });
    brow.rotation.z = -side * 0.12;
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skin);
    ear.position.set(0.215 * side, 0, 0);
    ear.scale.set(0.45, 0.8, 0.65);
    headGroup.add(ear);
  }
  const nose = cone(0.035, 0.11, 0, 0, -0.03, 0.235, { parent: headGroup, material: skin, cast: false });
  nose.rotation.x = Math.PI / 2 + 0.35;
  const mouth = box(0.09, 0.018, 0.015, 0x9a5a4a, 0, -0.145, 0.195, { parent: headGroup, cast: false });
  mouth.rotation.x = 0.15;
  // Hairstyles by hash: neat cap / spiky / topknot.
  const hairStyle = (h >> 7) % 3;
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  hairCap.position.y = 0.045;
  hairCap.scale.set(0.95, 1.05, 1.0);
  hairCap.castShadow = true;
  headGroup.add(hairCap);
  if (hairStyle === 1) {
    for (let i = 0; i < 7; i++) {
      const spike = cone(0.055, 0.2, 0, (i - 3) * 0.062, 0.3, -0.02 + (i % 2) * 0.05,
        { parent: headGroup, material: hairMat });
      spike.rotation.z = (i - 3) * -0.16;
    }
  } else if (hairStyle === 2) {
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), hairMat);
    knot.position.set(0, 0.32, -0.05);
    headGroup.add(knot);
    cyl(0.045, 0.045, 0.16, 0, 0, 0.24, -0.05, { parent: headGroup, material: hairMat });
  } else {
    const fringe = box(0.34, 0.09, 0.06, 0, 0, 0.19, 0.19, { parent: headGroup, material: hairMat });
    fringe.rotation.x = 0.35;
  }
  root.scale.setScalar(0.72);
  root.userData = { body, legL, legR, armL, armR, headGroup, weaponHolder: armR.weaponHolder, weaponTier: -1 };
  return root;
}
function setHeroWeapon(hero, tier) {
  if (hero.userData.weaponTier === tier) return;
  hero.userData.weaponTier = tier;
  const holder = hero.userData.weaponHolder;
  while (holder.children.length) holder.remove(holder.children[0]);
  if (tier > 0) holder.add(makeWeaponMesh(tier));
}
function animateHero(hero, state, dt, time) {
  const u = hero.userData;
  const speed = state.moving ? (state.running ? 1.55 : 1) : 0;
  u.phase = (u.phase || 0) + dt * (state.moving ? (state.running ? 11.5 : 8) : 0);
  const swing = Math.sin(u.phase) * (state.moving ? (state.running ? 0.85 : 0.6) : 0);
  if (state.dead) {
    u.body.rotation.x = lerp(u.body.rotation.x, -Math.PI / 2 + 0.12, Math.min(1, dt * 6));
    u.body.position.y = lerp(u.body.position.y, 0.25, Math.min(1, dt * 6));
    return;
  }
  u.body.rotation.x = lerp(u.body.rotation.x, state.moving && state.running ? 0.14 : 0, Math.min(1, dt * 8));
  const bob = state.moving ? Math.abs(Math.sin(u.phase)) * (state.running ? 0.11 : 0.06)
    : Math.sin(time * 1.8 + (u.seed || 0)) * 0.018;
  u.body.position.y = bob + (state.airborne ? 0.05 : 0);
  if (state.airborne) {
    u.legL.rotation.x = lerp(u.legL.rotation.x, -0.55, dt * 10);
    u.legR.rotation.x = lerp(u.legR.rotation.x, 0.4, dt * 10);
    u.armL.shoulder.rotation.x = lerp(u.armL.shoulder.rotation.x, -2.4, dt * 10);
    u.armR.shoulder.rotation.x = lerp(u.armR.shoulder.rotation.x, -2.1, dt * 10);
  } else {
    u.legL.rotation.x = swing;
    u.legR.rotation.x = -swing;
    u.armL.shoulder.rotation.x = -swing * 0.8;
    u.armL.elbow.rotation.x = -0.25 - Math.max(0, -swing) * 0.5;
    if (state.attacking > 0) {
      const k = 1 - state.attacking; // 0..1 through the swing
      u.armR.shoulder.rotation.x = -2.3 + k * 3.1;
      u.armR.elbow.rotation.x = -0.4 + k * 0.5;
      u.body.rotation.y = Math.sin(k * Math.PI) * -0.35;
    } else {
      u.armR.shoulder.rotation.x = swing * 0.8;
      u.armR.elbow.rotation.x = -0.25 - Math.max(0, swing) * 0.5;
      u.body.rotation.y = state.moving ? Math.sin(u.phase) * 0.06 : 0;
    }
  }
  u.headGroup.rotation.y = Math.sin(time * 0.6 + (u.seed || 0)) * (state.moving ? 0.04 : 0.14);
}

// Nameplate: profile photo (circle) + name + level, above the head.
function makeNameplate() {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 104;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  sprite.scale.set(2.5, 0.81, 1);
  sprite.position.y = 3.05;
  sprite.userData = { canvas, tex };
  return sprite;
}
function drawNameplate(sprite, profile) {
  const { canvas, tex } = sprite.userData;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 320, 104);
  g.fillStyle = 'rgba(15,13,26,.72)';
  g.beginPath();
  g.roundRect(28, 14, 264, 76, 38);
  g.fill();
  g.strokeStyle = 'rgba(255,217,122,.8)';
  g.lineWidth = 3;
  g.stroke();
  const drawText = () => {
    g.fillStyle = '#ffffff';
    g.font = 'bold 31px system-ui, "Noto Sans Myanmar", sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const name = String(profile.name || 'Player').slice(0, 14);
    g.fillText(name, 104, 42);
    g.fillStyle = '#ffd97a';
    g.font = 'bold 24px system-ui, sans-serif';
    g.fillText('Lv ' + (profile.level || 1), 104, 72);
    tex.needsUpdate = true;
  };
  // Avatar circle.
  g.save();
  g.beginPath(); g.arc(66, 52, 31, 0, 7); g.clip();
  g.fillStyle = '#f0a500'; g.fillRect(35, 21, 62, 62);
  if (profile.photo) {
    const img = new Image();
    img.onload = () => {
      g.save();
      g.beginPath(); g.arc(66, 52, 31, 0, 7); g.clip();
      g.drawImage(img, 35, 21, 62, 62);
      g.restore();
      drawText();
    };
    img.onerror = drawText;
    img.src = profile.photo;
  }
  g.restore();
  g.strokeStyle = '#ffd97a'; g.lineWidth = 3;
  g.beginPath(); g.arc(66, 52, 31, 0, 7); g.stroke();
  if (!profile.photo) {
    g.fillStyle = '#5a3a00';
    g.font = 'bold 34px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(profile.name || 'P').slice(0, 1).toUpperCase(), 66, 54);
    drawText();
  }
}

// Night enemy model: hunched dark figure with glowing eyes.
function makeEnemyMesh() {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1a26, roughness: 0.95 });
  const torso = cyl(0.3, 0.42, 1.05, 0, 0, 1.15, 0, { parent: group, material: dark });
  torso.rotation.x = 0.28;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x3a3444, roughness: 0.9 }));
  head.position.set(0, 1.92, 0.22);
  head.castShadow = true;
  group.add(head);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    eye.position.set(0.1 * side, 1.98, 0.46);
    group.add(eye);
    const arm = cyl(0.07, 0.05, 1.05, 0, 0.42 * side, 1.05, 0.18, { parent: group, material: dark });
    arm.rotation.x = -0.7;
    arm.rotation.z = side * 0.25;
    const leg = cyl(0.09, 0.07, 0.85, 0, 0.18 * side, 0.42, 0, { parent: group, material: dark });
    leg.rotation.x = side * 0.2;
  }
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.6, 18),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  group.add(blob);
  // HP bar.
  const barBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x220000, depthTest: false }));
  barBg.scale.set(1.15, 0.13, 1); barBg.position.y = 2.55;
  const barFg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff4030, depthTest: false }));
  barFg.scale.set(1.1, 0.09, 1); barFg.position.y = 2.55;
  group.add(barBg); group.add(barFg);
  group.userData = { barFg, phase: Math.random() * 6.28 };
  return group;
}
function makeLootMesh() {
  const group = new THREE.Group();
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 }));
  sack.position.y = 0.4; sack.scale.y = 0.85; sack.castShadow = true;
  group.add(sack);
  cyl(0.16, 0.24, 0.3, 0x6e5540, 0, 0.85, 0, { parent: group });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: cloudTex, color: 0xffd94d, transparent: true, opacity: 0.75, depthWrite: false,
  }));
  glow.scale.set(2.2, 2.2, 1);
  glow.position.y = 0.7;
  group.add(glow);
  const coin = cyl(0.3, 0.3, 0.07, 0, 0.45, 0.75, 0.25, {
    parent: group,
    material: new THREE.MeshStandardMaterial({ color: 0xffd94d, metalness: 0.7, roughness: 0.25 }),
  });
  coin.rotation.x = Math.PI / 2.4;
  return group;
}

// ------------------------------------------------------- server connection
// In the APK (file://) or when testing, the server address can be set
// once and is remembered. On the hosted website it is same-origin.
const urlParams = new URLSearchParams(location.search);
if (urlParams.get('server')) localStorage.setItem('sm_server', urlParams.get('server').replace(/\/$/, ''));
let SERVER_BASE = (localStorage.getItem('sm_server') || '').replace(/\/$/, '');
const apiUrl = (p) => SERVER_BASE + p;
function wsUrl() {
  if (SERVER_BASE) return SERVER_BASE.replace(/^http/, 'ws') + '/ws';
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}
{
  const row = document.createElement('div');
  row.style.cssText = 'margin-top:14px;font-size:13px;color:#888';
  const label = document.createElement('span');
  const updateLabel = () => {
    label.textContent = 'Server: ' + (SERVER_BASE || location.host || 'မသတ်မှတ်ရသေး');
  };
  updateLabel();
  const btn = document.createElement('button');
  btn.textContent = 'ပြောင်းမယ်';
  btn.className = 'ghostBtn';
  btn.style.cssText = 'width:auto;margin:0 0 0 8px;padding:4px 10px;color:#b96a00;font-weight:700';
  btn.addEventListener('click', () => {
    const value = prompt('Server လိပ်စာ (ဥပမာ https://game.example.com သို့မဟုတ် http://1.2.3.4:3000)\nအလွတ်ထားရင် ဒီ website ရဲ့ server ကို သုံးမယ်။', SERVER_BASE);
    if (value === null) return;
    SERVER_BASE = value.trim().replace(/\/$/, '');
    if (SERVER_BASE) localStorage.setItem('sm_server', SERVER_BASE);
    else localStorage.removeItem('sm_server');
    updateLabel();
  });
  row.append(label, btn);
  document.querySelector('.loginCard').appendChild(row);
  if (location.protocol === 'file:' && !SERVER_BASE) {
    loginMsg('အရင်ဆုံး Server လိပ်စာ သတ်မှတ်ပါ (အောက်က "ပြောင်းမယ်")။');
  }
}

// -------------------------------------------------------------- game state
let ws = null;
let connected = false;
let myId = null;
const remotePlayers = new Map(); // id -> {profile, hero, plate, target:{}, state}
const enemyMeshes = new Map();
const lootMeshes = new Map();
const me = {
  x: 0, y: 0, z: 26, ry: Math.PI, vy: 0, airborne: false,
  moving: false, running: false, dead: false, attackAnim: 0,
  health: 100, hunger: 100,
};
let myHero = null;
let clockState = { hour: 8, isNight: false, day: 1, dayLengthSec: 600, receivedAt: Date.now() };
let onlineCount = 1;

function toast(text, ms = 2600) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), ms);
}
function feed(text) {
  const boxEl = $('feed');
  const item = document.createElement('div');
  item.className = 'feedItem';
  item.textContent = text;
  boxEl.appendChild(item);
  while (boxEl.children.length > 3) boxEl.removeChild(boxEl.firstChild);
  setTimeout(() => { if (item.parentNode) item.parentNode.removeChild(item); }, 5200);
}
let audioCtx = null;
function beep(freq, dur = 0.12, type = 'sine', gain = 0.06) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch { /* audio unavailable */ }
}

function updateSelfHud() {
  if (!self) return;
  $('profileName').textContent = self.name;
  $('profileSub').textContent = 'Lv ' + self.level + ' · ' + self.currency + ' ကျပ်';
  const avatar = self.photo ||
    'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84">' +
      '<rect width="84" height="84" fill="#f0a500"/>' +
      '<text x="42" y="56" font-size="42" text-anchor="middle" fill="#5a3a00" font-family="sans-serif" font-weight="bold">' +
      String(self.name || 'P').slice(0, 1).toUpperCase() + '</text></svg>');
  $('profileAvatar').src = avatar;
  $('profileBigAvatar').src = avatar;
  renderFoodBar();
}
const FOOD_EMOJI = { mohinga: '🍜', laphet: '🥗', juice: '🧃', meal: '🍛', medicine: '💊', snacks: '🍪' };
function renderFoodBar() {
  const bar = $('foodBar');
  bar.innerHTML = '';
  if (!self || !self.food) return;
  for (const [itemId, count] of Object.entries(self.food)) {
    if (!count) continue;
    const item = findFoodClient(itemId);
    const btn = document.createElement('button');
    btn.className = 'foodBtn';
    btn.innerHTML = (FOOD_EMOJI[itemId] || '🍽️') + ' ' + (item ? item.name : itemId) + ' <b>×' + count + '</b>';
    btn.addEventListener('click', () => sendWs({ type: 'eat', item: itemId }));
    bar.appendChild(btn);
  }
}
function findFoodClient(itemId) {
  for (const list of Object.values(shopData.food || {})) {
    const found = list.find((f) => f.id === itemId);
    if (found) return found;
  }
  return null;
}
function sendWs(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function ensureRemotePlayer(profile) {
  let entry = remotePlayers.get(profile.id);
  if (!entry) {
    const hero = makeHero(profile.id);
    hero.userData.seed = hashCode(profile.id) % 10;
    const plate = makeNameplate();
    hero.add(plate);
    scene.add(hero);
    entry = { profile, hero, plate, target: null, state: null };
    remotePlayers.set(profile.id, entry);
  }
  entry.profile = { ...entry.profile, ...profile };
  drawNameplate(entry.plate, entry.profile);
  setHeroWeapon(entry.hero, entry.profile.weaponTier || 0);
  return entry;
}
function removeRemotePlayer(id) {
  const entry = remotePlayers.get(id);
  if (!entry) return;
  scene.remove(entry.hero);
  remotePlayers.delete(id);
}

function connectWs() {
  ws = new WebSocket(wsUrl());
  ws.addEventListener('open', () => sendWs({ type: 'auth', token }));
  ws.addEventListener('message', (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    handleServerMessage(msg);
  });
  ws.addEventListener('close', (event) => {
    connected = false;
    if (event.code === 4001) { // session invalid
      localStorage.removeItem('sm_token');
      token = '';
      location.reload();
      return;
    }
    if (self) setTimeout(connectWs, 2500); // auto-reconnect into the same world
  });
  ws.addEventListener('error', () => { try { ws.close(); } catch { /* ignore */ } });
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'welcome': {
      connected = true;
      self = msg.self;
      myId = self.id;
      shopData = { shops: msg.shops, weapons: msg.weapons, food: msg.food };
      me.x = msg.spawn.x; me.y = msg.spawn.y; me.z = msg.spawn.z;
      me.health = self.health; me.hunger = self.hunger;
      clockState = { ...msg.clock, receivedAt: Date.now() };
      for (const p of msg.players) {
        if (p.id === myId) continue;
        const entry = ensureRemotePlayer(p);
        entry.target = p.state;
        entry.state = p.state;
        entry.hero.position.set(p.state.x, p.state.y, p.state.z);
      }
      if (!myHero) {
        myHero = makeHero(myId);
        myHero.userData.seed = 1;
        const plate = makeNameplate();
        myHero.add(plate);
        myHero.userData.plate = plate;
        scene.add(myHero);
      }
      drawNameplate(myHero.userData.plate, self);
      setHeroWeapon(myHero, self.weaponTier || 0);
      updateSelfHud();
      $('loading').classList.add('hidden');
      break;
    }
    case 'joined':
      if (msg.player.id !== myId) {
        const entry = ensureRemotePlayer(msg.player);
        entry.target = msg.player.state;
        entry.state = msg.player.state;
        entry.hero.position.set(msg.player.state.x, msg.player.state.y, msg.player.state.z);
        feed('👋 ' + msg.player.name + ' ဝင်လာပြီ');
      }
      break;
    case 'left': {
      const entry = remotePlayers.get(msg.playerId);
      if (entry) feed('👋 ' + entry.profile.name + ' ထွက်သွားပြီ');
      removeRemotePlayer(msg.playerId);
      break;
    }
    case 'profile': {
      if (msg.player.id === myId) {
        self = { ...self, ...msg.player };
        if (myHero) {
          drawNameplate(myHero.userData.plate, self);
          setHeroWeapon(myHero, self.weaponTier || 0);
        }
        updateSelfHud();
      } else {
        ensureRemotePlayer(msg.player);
      }
      break;
    }
    case 'profileSelf':
      self = msg.profile;
      if (myHero) setHeroWeapon(myHero, self.weaponTier || 0);
      updateSelfHud();
      break;
    case 'state': {
      clockState = { ...msg.clock, receivedAt: Date.now() };
      onlineCount = msg.players.length;
      const seen = new Set();
      for (const state of msg.players) {
        if (state.id === myId) {
          me.health = state.health;
          me.dead = state.dead;
          continue;
        }
        seen.add(state.id);
        let entry = remotePlayers.get(state.id);
        if (!entry) {
          entry = ensureRemotePlayer({ id: state.id, name: state.name, level: state.level, weaponTier: state.weaponTier });
          entry.hero.position.set(state.x, state.y, state.z);
        }
        entry.target = state;
        entry.state = state;
        if (entry.profile.level !== state.level || entry.profile.name !== state.name) {
          entry.profile.level = state.level;
          entry.profile.name = state.name;
          drawNameplate(entry.plate, entry.profile);
        }
        setHeroWeapon(entry.hero, state.weaponTier || 0);
      }
      for (const id of [...remotePlayers.keys()]) {
        if (!seen.has(id)) removeRemotePlayer(id);
      }
      // Enemies
      const seenEnemies = new Set();
      for (const enemy of msg.enemies) {
        seenEnemies.add(enemy.id);
        let mesh = enemyMeshes.get(enemy.id);
        if (!mesh) {
          mesh = makeEnemyMesh();
          mesh.position.set(enemy.x, 0, enemy.z);
          scene.add(mesh);
          enemyMeshes.set(enemy.id, mesh);
        }
        mesh.userData.target = enemy;
        mesh.userData.barFg.scale.x = 1.1 * clamp(enemy.hp / enemy.maxHp, 0, 1);
      }
      for (const [id, mesh] of [...enemyMeshes]) {
        if (!seenEnemies.has(id)) { scene.remove(mesh); enemyMeshes.delete(id); }
      }
      // Loot
      const seenLoot = new Set();
      for (const loot of msg.loots) {
        seenLoot.add(loot.id);
        if (!lootMeshes.has(loot.id)) {
          const mesh = makeLootMesh();
          mesh.position.set(loot.x, 0, loot.z);
          scene.add(mesh);
          lootMeshes.set(loot.id, mesh);
        }
      }
      for (const [id, mesh] of [...lootMeshes]) {
        if (!seenLoot.has(id)) { scene.remove(mesh); lootMeshes.delete(id); }
      }
      break;
    }
    case 'chat': {
      const boxEl = $('chatMessages');
      const line = document.createElement('div');
      const name = document.createElement('span');
      name.className = 'chatName';
      name.textContent = msg.from.name + ' (Lv' + msg.from.level + '): ';
      line.append(name, document.createTextNode(msg.text));
      boxEl.appendChild(line);
      while (boxEl.children.length > 80) boxEl.removeChild(boxEl.firstChild);
      boxEl.scrollTop = boxEl.scrollHeight;
      if ($('chatPanel').classList.contains('hidden')) {
        $('chatBtn').classList.add('on');
        feed('💬 ' + msg.from.name + ': ' + msg.text.slice(0, 40));
      }
      break;
    }
    case 'event': {
      if (msg.kind === 'death') {
        feed(msg.killerName
          ? '☠️ ' + msg.killerName + ' က ' + msg.victimName + ' ကို သတ်လိုက်ပြီ'
          : '☠️ ' + msg.victimName + ' သေသွားပြီ');
      } else if (msg.kind === 'dawn') {
        toast('🌅 မိုးလင်းပြီ — Day ' + msg.day);
        beep(660, 0.18);
      } else if (msg.kind === 'dusk') {
        toast('🌙 ညရောက်ပြီ — သတိထားပါ');
        beep(330, 0.2, 'triangle');
      } else if (msg.kind === 'attack') {
        const entry = msg.playerId === myId ? null : remotePlayers.get(msg.playerId);
        if (entry) entry.attackAnim = 1;
        if (msg.hit && msg.playerId === myId) beep(180, 0.07, 'square', 0.04);
      } else if (msg.kind === 'enemyHit') {
        const mesh = enemyMeshes.get(msg.enemyId);
        if (mesh) mesh.userData.flash = 1;
      }
      break;
    }
    case 'damage': {
      const flash = $('damageFlash');
      flash.style.opacity = '1';
      setTimeout(() => { flash.style.opacity = '0'; }, 160);
      beep(120, 0.12, 'sawtooth', 0.05);
      if (navigator.vibrate) navigator.vibrate(60);
      break;
    }
    case 'youDied': {
      $('deathSub').textContent = msg.killerName
        ? msg.killerName + ' က သတ်လိုက်တယ်။ ပစ္စည်းတွေ ကျန်ရစ်ခဲ့ပြီ…'
        : 'ပစ္စည်းတွေ ကျန်ရစ်ခဲ့ပြီ…';
      $('deathOverlay').classList.remove('hidden');
      beep(90, 0.5, 'sawtooth', 0.07);
      break;
    }
    case 'respawn': {
      me.x = msg.spawn.x; me.y = msg.spawn.y; me.z = msg.spawn.z;
      me.dead = false;
      self = msg.profile;
      $('deathOverlay').classList.add('hidden');
      updateSelfHud();
      break;
    }
    case 'levelup': {
      self = msg.profile;
      toast('⭐ Level ' + msg.level + ' တက်သွားပြီ! +' + msg.reward + ' ကျပ်');
      beep(784, 0.16); setTimeout(() => beep(1047, 0.22), 140);
      if (myHero) drawNameplate(myHero.userData.plate, self);
      updateSelfHud();
      break;
    }
    case 'reward':
      if (self) self.currency = msg.currency;
      feed('💰 +' + msg.gained + ' ကျပ်');
      updateSelfHud();
      break;
    case 'looted':
      self = msg.profile;
      toast('🎒 ကောက်ရပြီ: ' + msg.currency + ' ကျပ်' +
        (Object.keys(msg.food).length ? ' + အစားအစာ' : ''));
      beep(988, 0.12);
      updateSelfHud();
      break;
    case 'received':
      toast('🎁 ' + msg.fromName + ' က ' +
        (msg.kind === 'currency' ? msg.amount + ' ကျပ်' : msg.item) + ' ပေးလိုက်တယ်');
      beep(880, 0.14);
      break;
    case 'shopResult': {
      if (msg.ok) {
        self = msg.profile;
        $('shopMsg').textContent = 'ဝယ်ပြီးပြီ ✔';
        $('shopMsg').style.color = '#1e8449';
        beep(1175, 0.1);
        if (myHero) setHeroWeapon(myHero, self.weaponTier || 0);
        updateSelfHud();
        renderShop(currentShop);
      } else {
        $('shopMsg').textContent = {
          not_enough_currency: 'ကျပ် မလောက်ဘူး။',
          too_far: 'ဆိုင်နဲ့ ဝေးနေတယ်။',
          already_owned: 'ရှိပြီးသား။',
          bag_full: 'အိတ် ပြည့်နေပြီ (၁၀ ခုအထိ)။',
        }[msg.error] || 'ဝယ်လို့ မရဘူး။';
        $('shopMsg').style.color = '#c0392b';
      }
      break;
    }
    case 'giveResult':
      if (msg.ok) {
        self = msg.profile;
        $('tradeMsg').textContent = 'ပေးပြီးပြီ ✔';
        $('tradeMsg').style.color = '#1e8449';
        updateSelfHud();
        renderTrade();
      } else {
        $('tradeMsg').textContent = 'ပေးလို့ မရဘူး (နီးနီးကပ်ကပ် နေပါ)။';
        $('tradeMsg').style.color = '#c0392b';
      }
      break;
    default: break;
  }
}

// ---------------------------------------------------------------- controls
const keys = {};
let camYaw = Math.PI;
let camPitch = 0.32;
let runToggled = false;
const joy = { active: false, id: null, dx: 0, dy: 0 };
window.addEventListener('keydown', (e) => {
  if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); jump(); }
  if (e.code === 'KeyF' || e.code === 'KeyJ') attack();
  if (e.code === 'KeyE') interact();
  if (e.code === 'Enter') toggleChat(true);
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function jump() {
  if (!me.airborne && !me.dead) { me.vy = 6.4; me.airborne = true; }
}
function attack() {
  if (me.dead || !connected) return;
  me.attackAnim = 1;
  sendWs({ type: 'attack' });
  beep(240, 0.05, 'square', 0.025);
}
$('attackBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); attack(); });
$('jumpBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
$('runBtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  runToggled = !runToggled;
  $('runBtn').classList.toggle('on', runToggled);
});

// Virtual joystick.
{
  const base = $('joystick');
  const knob = $('joystickKnob');
  const setKnob = (dx, dy) => {
    knob.style.transform = 'translate(calc(-50% + ' + dx * 38 + 'px), calc(-50% + ' + dy * 38 + 'px))';
  };
  base.addEventListener('pointerdown', (e) => {
    joy.active = true; joy.id = e.pointerId;
    base.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  base.addEventListener('pointermove', (e) => { if (joy.active && e.pointerId === joy.id) moveJoy(e); });
  const endJoy = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.active = false; joy.dx = 0; joy.dy = 0;
    setKnob(0, 0);
  };
  base.addEventListener('pointerup', endJoy);
  base.addEventListener('pointercancel', endJoy);
  function moveJoy(e) {
    const rect = base.getBoundingClientRect();
    let dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    let dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy.dx = dx; joy.dy = dy;
    setKnob(dx, dy);
  }
}
// Drag to look (mouse or touch on the right side of the screen).
{
  let lookId = null; let lastX = 0; let lastY = 0;
  const canvas = $('game');
  canvas.addEventListener('pointerdown', (e) => {
    lookId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    camYaw -= (e.clientX - lastX) * 0.0052;
    camPitch = clamp(camPitch + (e.clientY - lastY) * 0.004, -0.12, 1.15);
    lastX = e.clientX; lastY = e.clientY;
  });
  const end = (e) => { if (e.pointerId === lookId) lookId = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

function resolveCollisions(pos, radius = 0.55) {
  for (const c of colliders) {
    if (pos.x > c.minX - radius && pos.x < c.maxX + radius &&
        pos.z > c.minZ - radius && pos.z < c.maxZ + radius) {
      const pushLeft = pos.x - (c.minX - radius);
      const pushRight = (c.maxX + radius) - pos.x;
      const pushUp = pos.z - (c.minZ - radius);
      const pushDown = (c.maxZ + radius) - pos.z;
      const min = Math.min(pushLeft, pushRight, pushUp, pushDown);
      if (min === pushLeft) pos.x = c.minX - radius;
      else if (min === pushRight) pos.x = c.maxX + radius;
      else if (min === pushUp) pos.z = c.minZ - radius;
      else pos.z = c.maxZ + radius;
    }
  }
  pos.x = clamp(pos.x, -235, 235);
  pos.z = clamp(pos.z, -235, 232);
}

let lastSentMove = 0;
function updateMe(dt, time) {
  if (!myHero) return;
  let inputX = 0; let inputZ = 0;
  if (keys.KeyW || keys.ArrowUp) inputZ -= 1;
  if (keys.KeyS || keys.ArrowDown) inputZ += 1;
  if (keys.KeyA || keys.ArrowLeft) inputX -= 1;
  if (keys.KeyD || keys.ArrowRight) inputX += 1;
  if (joy.active) { inputX += joy.dx; inputZ += joy.dy; }
  const inputLen = Math.hypot(inputX, inputZ);
  me.moving = inputLen > 0.18 && !me.dead;
  me.running = runToggled || keys.ShiftLeft || keys.ShiftRight;
  if (me.moving) {
    const speed = me.running ? 8.6 : 5.1;
    const nx = inputX / Math.max(1, inputLen);
    const nz = inputZ / Math.max(1, inputLen);
    // Camera-relative movement.
    const sin = Math.sin(camYaw); const cos = Math.cos(camYaw);
    const worldX = -nx * cos - nz * sin;
    const worldZ = -nx * sin - nz * cos;
    // Note: forward on screen is -Z in camera space; convert below.
    const moveX = worldX;
    const moveZ = worldZ;
    const targetRy = Math.atan2(moveX, moveZ);
    let diff = targetRy - me.ry;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    me.ry += diff * Math.min(1, dt * 12);
    me.x += moveX * speed * dt;
    me.z += moveZ * speed * dt;
    resolveCollisions(me);
  }
  const groundY = groundHeightAt(me.x, me.z, me.y);
  if (me.airborne || me.y > groundY + 0.02) {
    me.vy -= 17 * dt;
    me.y += me.vy * dt;
    if (me.y <= groundY) { me.y = groundY; me.vy = 0; me.airborne = false; }
  } else {
    me.y = groundY;
  }
  if (me.attackAnim > 0) me.attackAnim = Math.max(0, me.attackAnim - dt / 0.38);
  myHero.position.set(me.x, me.y, me.z);
  myHero.rotation.y = me.ry;
  animateHero(myHero, {
    moving: me.moving, running: me.running, airborne: me.airborne,
    dead: me.dead, attacking: me.attackAnim,
  }, dt, time);
  const now = performance.now();
  if (connected && now - lastSentMove > 80) {
    lastSentMove = now;
    sendWs({
      type: 'move', x: me.x, y: me.y, z: me.z, ry: me.ry,
      moving: me.moving, running: me.running,
    });
  }
  // Third-person camera.
  const camDist = 8.5;
  const camX = me.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const camZ = me.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  const camY = me.y + 2.4 + Math.sin(camPitch) * camDist;
  camera.position.lerp(new THREE.Vector3(camX, Math.max(camY, groundHeightAt(camX, camZ, camY) + 0.7), camZ),
    Math.min(1, dt * 9));
  camera.lookAt(me.x, me.y + 2.1, me.z);
  sky.position.copy(camera.position);
  sun.target.position.set(me.x, 0, me.z);
}

// ------------------------------------------------------------------- panels
document.querySelectorAll('.closeBtn').forEach((btn) => {
  btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
});
$('profileTab').addEventListener('click', () => {
  if (!self) return;
  $('nameInput').value = self.name;
  $('profileStats').innerHTML =
    '⭐ Level <b>' + self.level + '</b> · ရှင်သန်ခဲ့တဲ့နေ့ <b>' + self.daysSurvived + '</b> ရက်<br>' +
    '💰 <b>' + self.currency + '</b> ကျပ် · လက်နက် <b>' +
    ((shopData.weapons[self.weaponTier] || {}).name || 'လက်သီး') + '</b><br>' +
    '📧 ' + (self.email || '');
  $('profilePanel').classList.remove('hidden');
});
// Graphics quality selector inside the profile panel.
{
  const label = document.createElement('label');
  label.textContent = 'Graphic အရည်အသွေး';
  const select = document.createElement('select');
  select.style.cssText = 'width:100%;padding:11px;font-size:16px;border:2px solid #e3d5b8;border-radius:12px;background:#fff';
  for (const [value, text] of [['low', 'Low (မြန်)'], ['medium', 'Medium (အကြံပြု)'], ['high', 'High (အလှဆုံး)']]) {
    const opt = document.createElement('option');
    opt.value = value; opt.textContent = text;
    if (value === qualityName) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    qualityName = select.value;
    localStorage.setItem('sm_quality', qualityName);
    applyQuality();
    toast('Graphic: ' + select.options[select.selectedIndex].textContent);
  });
  const card = document.querySelector('#profilePanel .panelCard');
  card.insertBefore(label, $('saveProfileBtn'));
  card.insertBefore(select, $('saveProfileBtn'));
}
let pendingPhoto = undefined;
$('photoInput').addEventListener('change', () => {
  const file = $('photoInput').files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const g = c.getContext('2d');
    const side = Math.min(img.width, img.height);
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
    pendingPhoto = c.toDataURL('image/jpeg', 0.82);
    $('profileBigAvatar').src = pendingPhoto;
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
});
$('saveProfileBtn').addEventListener('click', async () => {
  const body = { name: $('nameInput').value.trim() };
  if (pendingPhoto !== undefined) body.photo = pendingPhoto;
  try {
    const res = await fetch(apiUrl('/api/profile'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!data.ok) { $('profileMsg').textContent = 'သိမ်းလို့ မရဘူး။'; return; }
    self = data.profile;
    pendingPhoto = undefined;
    $('profileMsg').textContent = 'သိမ်းပြီးပြီ ✔';
    $('profileMsg').style.color = '#1e8449';
    if (myHero) drawNameplate(myHero.userData.plate, self);
    updateSelfHud();
  } catch { $('profileMsg').textContent = 'ချိတ်ဆက်မှု မရဘူး။'; }
});
$('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('sm_token');
  location.reload();
});

// Shops / trade interaction.
let currentShop = null;
const SHOP_TITLES = { weapon: '⚔️ လက်နက်ဆိုင်', snack: '🍜 မုန့်ဆိုင်', market: '🧺 ဈေးဆိုင်' };
function renderShop(shopKey) {
  if (!shopKey || !self) return;
  currentShop = shopKey;
  $('shopTitle').textContent = SHOP_TITLES[shopKey] || 'ဆိုင်';
  $('shopCurrency').textContent = '💰 ' + self.currency + ' ကျပ်';
  const list = $('shopItems');
  list.innerHTML = '';
  const addItem = (name, desc, price, disabled, onBuy) => {
    const row = document.createElement('div');
    row.className = 'shopItem';
    const left = document.createElement('div');
    left.innerHTML = '<div class="itemName"></div><div class="itemDesc"></div>';
    left.querySelector('.itemName').textContent = name;
    left.querySelector('.itemDesc').textContent = desc;
    const btn = document.createElement('button');
    btn.className = 'buyBtn';
    btn.textContent = price + ' ကျပ်';
    btn.disabled = disabled;
    btn.addEventListener('click', onBuy);
    row.append(left, btn);
    list.appendChild(row);
  };
  if (shopKey === 'weapon') {
    for (const weapon of shopData.weapons) {
      if (weapon.tier === 0) continue;
      const owned = self.weaponTier >= weapon.tier;
      addItem(
        (weapon.tier === 1 ? '🏏 ' : weapon.tier === 2 ? '🔪 ' : '🔫 ') + weapon.name,
        'ထိခိုက်မှု ' + weapon.damage + (owned ? ' · ရှိပြီးသား' : ''),
        weapon.price, owned || self.currency < weapon.price,
        () => sendWs({ type: 'buy', shop: 'weapon', tier: weapon.tier }));
    }
  } else {
    for (const item of shopData.food[shopKey] || []) {
      addItem(
        (FOOD_EMOJI[item.id] || '🍽️') + ' ' + item.name,
        'ဆာလောင်မှု +' + item.hunger + ' · အသက် +' + item.heal,
        item.price, self.currency < item.price,
        () => sendWs({ type: 'buy', shop: shopKey, item: item.id }));
    }
  }
}
function nearbyPlayers(maxDist = 7) {
  const result = [];
  for (const entry of remotePlayers.values()) {
    if (!entry.state || entry.state.dead) continue;
    const d = Math.hypot(entry.state.x - me.x, entry.state.z - me.z);
    if (d < maxDist) result.push({ entry, dist: d });
  }
  return result.sort((a, b) => a.dist - b.dist);
}
function renderTrade() {
  const list = $('tradeList');
  list.innerHTML = '';
  const nearby = nearbyPlayers();
  if (!nearby.length) {
    list.innerHTML = '<div style="padding:14px 4px;color:#777">အနီးမှာ ဘယ်သူမှ မရှိဘူး။</div>';
    return;
  }
  for (const { entry } of nearby) {
    const row = document.createElement('div');
    row.className = 'tradeRow';
    const title = document.createElement('div');
    title.className = 'tradeName';
    title.textContent = entry.profile.name + ' · Lv ' + entry.profile.level;
    const btns = document.createElement('div');
    btns.className = 'tradeBtns';
    for (const amount of [50, 100, 500]) {
      const btn = document.createElement('button');
      btn.textContent = '💰 ' + amount + ' ပေး';
      btn.addEventListener('click', () =>
        sendWs({ type: 'give', targetId: entry.profile.id, kind: 'currency', amount }));
      btns.appendChild(btn);
    }
    for (const [itemId, count] of Object.entries(self.food || {})) {
      if (!count) continue;
      const item = findFoodClient(itemId);
      const btn = document.createElement('button');
      btn.textContent = (FOOD_EMOJI[itemId] || '🍽️') + ' ' + (item ? item.name : itemId) + ' ပေး';
      btn.addEventListener('click', () =>
        sendWs({ type: 'give', targetId: entry.profile.id, kind: 'food', item: itemId }));
      btns.appendChild(btn);
    }
    row.append(title, btns);
    list.appendChild(row);
  }
}
function nearestShop() {
  for (const [key, shop] of Object.entries(shopData.shops || {})) {
    if (Math.hypot(shop.x - me.x, shop.z - me.z) < shop.radius) return key;
  }
  return null;
}
function interact() {
  const shop = nearestShop();
  if (shop) {
    $('shopMsg').textContent = '';
    renderShop(shop);
    $('shopPanel').classList.remove('hidden');
    return;
  }
  if (nearbyPlayers().length) {
    $('tradeMsg').textContent = '';
    renderTrade();
    $('tradePanel').classList.remove('hidden');
  }
}
$('interactBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); interact(); });
setInterval(() => {
  const btn = $('interactBtn');
  if (!self || me.dead) { btn.classList.add('hidden'); return; }
  const shop = nearestShop();
  if (shop) {
    btn.textContent = '🛒';
    btn.classList.remove('hidden');
  } else if (nearbyPlayers().length) {
    btn.textContent = '🤝';
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}, 300);

// Chat.
function toggleChat(forceOpen) {
  const panel = $('chatPanel');
  const open = forceOpen === true ? true : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  $('chatBtn').classList.remove('on');
  if (open) $('chatInput').focus();
}
$('chatBtn').addEventListener('click', () => toggleChat());
function sendChat() {
  const text = $('chatInput').value.trim();
  if (!text) return;
  sendWs({ type: 'chat', text });
  $('chatInput').value = '';
}
$('chatSendBtn').addEventListener('click', sendChat);
$('chatInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendChat();
  e.stopPropagation();
});

// ------------------------------------------------------------- day / night
const SKY_STOPS = [
  // hour, top, horizon, sunIntensity, hemiIntensity, fog
  [0, 0x060a1e, 0x101a33, 0.0, 0.22, 0x0d1526],
  [5, 0x0a1230, 0x2a2a4a, 0.0, 0.26, 0x141c33],
  [6.5, 0x4a6fa5, 0xffb36b, 1.1, 0.55, 0xd9a37a],
  [9, 0x3d7dc4, 0xcfe8f7, 2.4, 0.95, 0xbcd9ea],
  [16, 0x3a74bd, 0xc4e2f2, 2.3, 0.92, 0xb4d2e6],
  [18.5, 0x3c4a7d, 0xff9a56, 1.0, 0.55, 0xc98a6b],
  [19.8, 0x0a1230, 0x33244d, 0.0, 0.28, 0x161c33],
  [24, 0x060a1e, 0x101a33, 0.0, 0.22, 0x0d1526],
];
function currentHour() {
  const elapsed = (Date.now() - clockState.receivedAt) / 1000;
  return (clockState.hour + elapsed / clockState.dayLengthSec * 24) % 24;
}
const _c1 = new THREE.Color(); const _c2 = new THREE.Color();
function updateDayNight() {
  const hour = currentHour();
  let a = SKY_STOPS[0]; let b = SKY_STOPS[SKY_STOPS.length - 1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (hour >= SKY_STOPS[i][0] && hour <= SKY_STOPS[i + 1][0]) {
      a = SKY_STOPS[i]; b = SKY_STOPS[i + 1]; break;
    }
  }
  const t = clamp((hour - a[0]) / Math.max(0.001, b[0] - a[0]), 0, 1);
  skyUniforms.topColor.value.copy(_c1.setHex(a[1])).lerp(_c2.setHex(b[1]), t);
  skyUniforms.horizonColor.value.copy(_c1.setHex(a[2])).lerp(_c2.setHex(b[2]), t);
  scene.fog.color.copy(_c1.setHex(a[5])).lerp(_c2.setHex(b[5]), t);
  scene.background.copy(scene.fog.color);
  sun.intensity = lerp(a[3], b[3], t);
  hemi.intensity = lerp(a[4], b[4], t);
  const sunAngle = ((hour - 6) / 12) * Math.PI; // sunrise east -> sunset west
  const sunDir = new THREE.Vector3(Math.cos(sunAngle), Math.sin(sunAngle), 0.35).normalize();
  sun.position.copy(sunDir).multiplyScalar(180).add(new THREE.Vector3(me.x, 0, me.z));
  sun.color.setHex(hour < 8 || hour > 17 ? 0xffb36b : 0xfff2d0);
  sunDisc.position.copy(camera.position).addScaledVector(sunDir, 560);
  sunDisc.lookAt(camera.position);
  sunDisc.material.opacity = clamp(Math.sin(sunAngle) * 3, 0, 1);
  const moonAngle = ((hour - 18) / 12) * Math.PI;
  const moonDir = new THREE.Vector3(Math.cos(moonAngle), Math.sin(moonAngle), -0.3).normalize();
  moonLight.intensity = hour >= 19 || hour < 6 ? 0.55 : 0;
  moonLight.position.copy(moonDir).multiplyScalar(150).add(new THREE.Vector3(me.x, 0, me.z));
  moonDisc.position.copy(camera.position).addScaledVector(moonDir, 560);
  moonDisc.lookAt(camera.position);
  moonDisc.material.opacity = hour >= 18.5 || hour < 6.5 ? 0.95 : 0;
  const nightFactor = hour >= 19 || hour < 6 ? 1 : hour > 18 ? (hour - 18) : hour < 7 ? (7 - hour) : 0;
  starMat.opacity = clamp(nightFactor, 0, 1) * 0.95;
  lampGlowMat.opacity = clamp(nightFactor, 0, 1) * 0.8;
  lampHeadMat.color.setHex(nightFactor > 0.35 ? 0xffd98a : 0x8a8f96);
  for (const m of windowMats) {
    if ('emissiveIntensity' in m) m.emissiveIntensity = clamp(nightFactor, 0, 1) * 0.55;
  }
  cinemaLight.intensity = 18 + nightFactor * 30;
  for (const cloud of clouds) cloud.material.opacity = 0.85 - nightFactor * 0.55;
  const hh = Math.floor(hour);
  const mm = Math.floor((hour - hh) * 60);
  $('clockIcon').textContent = hour >= 19 || hour < 6 ? '🌙' : '☀️';
  $('clockText').textContent = 'Day ' + clockState.day + ' · ' +
    String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  $('onlineText').textContent = '👥 ' + onlineCount;
  return clamp(nightFactor, 0, 1);
}

// ---------------------------------------------------------------- minimap
function drawMinimap() {
  const canvas = $('minimap');
  const g = canvas.getContext('2d');
  const S = canvas.width;
  const scale = S / 500;
  const px = (x) => (x + 250) * scale;
  const pz = (z) => (z + 250) * scale;
  g.fillStyle = '#2d5a34';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#1d6f8e';
  g.fillRect(0, pz(194), S, S - pz(194));
  g.strokeStyle = '#4a4f58';
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(px(0), 0); g.lineTo(px(0), S); g.stroke();
  g.beginPath(); g.moveTo(0, pz(0)); g.lineTo(S, pz(0)); g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(px(-90), 0); g.lineTo(px(-90), S); g.stroke();
  g.beginPath(); g.moveTo(px(90), 0); g.lineTo(px(90), S); g.stroke();
  g.beginPath(); g.moveTo(0, pz(70)); g.lineTo(S, pz(70)); g.stroke();
  const marks = [
    [-120, -120, '#ffd94d', '🛕'], [135, 135, '#e08a4d', ''], [150, -150, '#9fd6ff', '✈'],
    [-110, 85, '#7ec8ff', '🚌'], [-34, -47, '#c4b5fd', '🎬'], [-36, 42, '#7ed957', '🧺'],
    [20, -30, '#ff7675', '⚔'], [20, -8, '#ffb8d1', '🍜'],
  ];
  g.font = '11px sans-serif';
  g.textAlign = 'center';
  for (const [x, z, color, icon] of marks) {
    g.fillStyle = color;
    g.beginPath(); g.arc(px(x), pz(z), 4, 0, 7); g.fill();
    if (icon) g.fillText(icon, px(x), pz(z) - 6);
  }
  for (const entry of remotePlayers.values()) {
    if (!entry.state) continue;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(px(entry.state.x), pz(entry.state.z), 3.2, 0, 7); g.fill();
  }
  const hour = currentHour();
  if (hour >= 19 || hour < 6) {
    g.fillStyle = '#ff4030';
    for (const mesh of enemyMeshes.values()) {
      g.beginPath(); g.arc(px(mesh.position.x), pz(mesh.position.z), 2.4, 0, 7); g.fill();
    }
  }
  g.fillStyle = '#ffd94d';
  g.strokeStyle = '#5a3a00';
  g.beginPath(); g.arc(px(me.x), pz(me.z), 4.6, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = '#ffd94d';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(px(me.x), pz(me.z));
  g.lineTo(px(me.x) + Math.sin(me.ry) * 10, pz(me.z) + Math.cos(me.ry) * 10);
  g.stroke();
}

// -------------------------------------------------------------------- loop
let lastFrameAt = performance.now();
let minimapTimer = 0;
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
  lastFrameAt = now;
  const time = now / 1000;
  const nightFactor = updateDayNight();
  updateTraffic(dt, nightFactor);
  if (self && myHero) {
    updateMe(dt, time);
    // Hunger drains locally for a smooth bar; server stays authoritative.
    if (!me.dead) {
      me.hunger = clamp(me.hunger - dt * (100 / (clockState.dayLengthSec * 0.85)), 0, 100);
    }
    $('healthFill').style.width = clamp(me.health, 0, 100) + '%';
    $('hungerFill').style.width = clamp(me.hunger, 0, 100) + '%';
  }
  for (const entry of remotePlayers.values()) {
    if (!entry.target) continue;
    const hero = entry.hero;
    const target = entry.target;
    hero.position.x = lerp(hero.position.x, target.x, Math.min(1, dt * 10));
    hero.position.y = lerp(hero.position.y, target.y, Math.min(1, dt * 10));
    hero.position.z = lerp(hero.position.z, target.z, Math.min(1, dt * 10));
    let diff = target.ry - hero.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    hero.rotation.y += diff * Math.min(1, dt * 10);
    if (entry.attackAnim > 0) entry.attackAnim = Math.max(0, entry.attackAnim - dt / 0.38);
    animateHero(hero, {
      moving: target.moving, running: target.running,
      airborne: target.y > groundHeightAt(target.x, target.z, target.y) + 0.25,
      dead: target.dead, attacking: entry.attackAnim || 0,
    }, dt, time);
  }
  for (const mesh of enemyMeshes.values()) {
    const target = mesh.userData.target;
    if (target) {
      mesh.position.x = lerp(mesh.position.x, target.x, Math.min(1, dt * 8));
      mesh.position.z = lerp(mesh.position.z, target.z, Math.min(1, dt * 8));
      mesh.rotation.y = target.ry;
    }
    mesh.position.y = Math.abs(Math.sin(time * 7 + mesh.userData.phase)) * 0.09;
    mesh.rotation.z = Math.sin(time * 7 + mesh.userData.phase) * 0.05;
    if (mesh.userData.flash > 0) {
      mesh.userData.flash = Math.max(0, mesh.userData.flash - dt * 6);
      mesh.scale.setScalar(1 + mesh.userData.flash * 0.12);
    }
  }
  for (const mesh of lootMeshes.values()) {
    mesh.rotation.y += dt * 1.6;
    mesh.position.y = Math.sin(time * 3 + mesh.position.x) * 0.12;
  }
  for (const beacon of beacons) beacon.material.opacity = 0.35 + Math.sin(time * 3) * 0.2;
  minimapTimer += dt;
  if (self && minimapTimer > 0.25) { minimapTimer = 0; drawMinimap(); }
  renderer.render(scene, camera);
}
applyQuality();
animate();

// --------------------------------------------------------------- enter game
let gameEntered = false;
function enterGame() {
  if (gameEntered) { connectWs(); return; }
  gameEntered = true;
  $('loginScreen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('loading').classList.remove('hidden');
  updateSelfHud();
  connectWs();
}
// Returning players skip login entirely and spawn straight into the world.
(async () => {
  if (!token) return;
  try {
    const res = await fetch(apiUrl('/api/me'), {
      headers: { Authorization: 'Bearer ' + token },
    });
    const data = await res.json();
    if (data.ok) {
      self = data.profile;
      enterGame();
    } else {
      localStorage.removeItem('sm_token');
      token = '';
    }
  } catch { /* stay on login screen */ }
})();
