// ===== 天色：整個世界一起變，120 分鐘一輪；看夕陽的小山丘 =====
// 一輪：白天 60 分、傍晚 15 分、夜晚 30 分、清晨 15 分。照伺服器的時間算，大家看到的是同一片天空。
// 一輪從每個雙數整點開始（台灣時間也一樣），所以每逢單數整點（7 點、9 點……）就是夕陽。
const DAY_MS = 120 * 60 * 1000;
// t：一輪裡的位置（0~1）。top/hor：天頂、地平線的顏色；hemi/gnd/hi：環境光；sun/si：太陽（晚上是月光）；el/az：光從哪裡來（仰角、方位）
// disc：天上那顆圓的顏色；star：星星；glow：路燈和遠方窗戶亮的程度
const SKY_KEYS = [
  { t: 0.000, top: '#b9d7ee', hor: '#fbe6cc', hemi: '#fff0dc', gnd: '#d6cc98', hi: 1.75, sun: '#ffdcb0', si: 1.55, el: 0.42, az: 1.3, disc: '#fff1c8', star: 0, glow: 0.15 },
  { t: 0.060, top: '#a9d6ee', hor: '#f6f1dc', hemi: '#fff6e0', gnd: '#d9d39a', hi: 1.9, sun: '#ffe9c4', si: 1.8, el: 0.79, az: -0.59, disc: '#fff8e0', star: 0, glow: 0 },
  { t: 0.440, top: '#a9d6ee', hor: '#f6f1dc', hemi: '#fff6e0', gnd: '#d9d39a', hi: 1.9, sun: '#ffe9c4', si: 1.8, el: 0.79, az: -0.59, disc: '#fff8e0', star: 0, glow: 0 },
  { t: 0.500, top: '#9fc4e6', hor: '#fbe2b4', hemi: '#ffe8c8', gnd: '#d6c592', hi: 1.75, sun: '#ffcf92', si: 1.85, el: 0.34, az: -1.25, disc: '#ffe6a8', star: 0, glow: 0.05 },
  { t: 0.560, top: '#8896cc', hor: '#ffa274', hemi: '#ffdcc8', gnd: '#c9a888', hi: 1.6, sun: '#ffa86a', si: 1.6, el: 0.1, az: -1.57, disc: '#ffb070', star: 0, glow: 0.35 },
  { t: 0.615, top: '#4e5c9c', hor: '#dc90a2', hemi: '#c2b4e4', gnd: '#7a7098', hi: 1.3, sun: '#e48ea4', si: 0.75, el: 0.02, az: -1.62, disc: '#ff9a8a', star: 0.35, glow: 0.8 },
  { t: 0.670, top: '#1f2b58', hor: '#3f5088', hemi: '#8ea6ea', gnd: '#46508c', hi: 1.15, sun: '#b4c8ff', si: 0.8, el: 0.9, az: 0.7, disc: '#f6f2dc', star: 1, glow: 1 },
  { t: 0.850, top: '#1f2b58', hor: '#3f5088', hemi: '#8ea6ea', gnd: '#46508c', hi: 1.15, sun: '#b4c8ff', si: 0.8, el: 0.9, az: 0.7, disc: '#f6f2dc', star: 1, glow: 1 },
  { t: 0.905, top: '#5a6aa8', hor: '#f0b4b8', hemi: '#d2c2e2', gnd: '#8a8098', hi: 1.35, sun: '#f2a8b8', si: 0.65, el: 0.06, az: 1.5, disc: '#ffc0b0', star: 0.3, glow: 0.6 },
  { t: 0.955, top: '#98b6e0', hor: '#ffd6b0', hemi: '#ffe2cc', gnd: '#cdbb94', hi: 1.6, sun: '#ffc8a0', si: 1.3, el: 0.22, az: 1.4, disc: '#ffe0b0', star: 0, glow: 0.2 },
];
SKY_KEYS.push({ ...SKY_KEYS[0], t: 1 });
// 晚上路燈、窗戶旁邊那一圈柔光（加在哪裡都可以，天色會管它們亮不亮）
const SKY_GLOWS = [];
const GLOW_TEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
function nightGlow(parent, pos, size, color = '#ffd98a', max = 0.85) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.position.set(...pos); s.scale.set(size, size, 1); s.visible = false; s.max = max; parent.add(s); SKY_GLOWS.push(s); return s;
}

function makeSky() {
  const hemi = scene.children.find(o => o.isHemisphereLight);
  const C = (h) => new THREE.Color(h);
  const KEYS = SKY_KEYS.map(k => ({ ...k, top: C(k.top), hor: C(k.hor), hemi: C(k.hemi), gnd: C(k.gnd), sun: C(k.sun), disc: C(k.disc) }));
  // 天空：一顆跟著鏡頭走的大球，裡面從地平線漸層到天頂，太陽旁邊一圈暈開的光
  const U = { top: { value: C('#a9d6ee') }, hor: { value: C('#f6f1dc') }, sd: { value: new V3(0, 1, 0) }, sc: { value: C('#fff') }, sg: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(185, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 sd; uniform vec3 sc; uniform float sg; varying vec3 vd; void main(){ vec3 d = normalize(vd); float k = smoothstep(-0.03, 0.55, d.y); vec3 c = mix(hor, top, pow(k, 0.8)); float s = max(dot(d, sd), 0.0); c += sc * (pow(s, 6.0) * 0.35 + pow(s, 40.0) * 0.4) * sg; gl_FragColor = vec4(c, 1.0); }' }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
  // 太陽（晚上是月亮）：一個圓，外面一圈光暈
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: '#fff', fog: false, depthWrite: false, transparent: true }));
  disc.renderOrder = -9; dome.add(disc);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: '#fff', transparent: true, opacity: 0.6, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(34, 34, 1); halo.renderOrder = -9; dome.add(halo);
  // 星星：上半邊的天空
  const stars = (() => { const r = rnd(321), n = 420, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = 0.08 + Math.pow(r(), 0.7) * 0.92, q = Math.sqrt(1 - y * y); p[i * 3] = Math.cos(a) * q * 175; p[i * 3 + 1] = y * 175; p[i * 3 + 2] = Math.sin(a) * q * 175; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fffbe8', size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    m.renderOrder = -9; m.frustumCulled = false; dome.add(m); return m; })();
  // 霧：平常只有很遠的地方淡淡一層；坐在山丘上看遠方的時候才拉近，讓地平線跟天空接在一起
  scene.fog = new THREE.Fog('#f6f1dc', 130, 270);
  // 時間：用伺服器回應的時間校正一次（只差幾秒也沒關係）
  let OFF = 0, FORCE = null;
  fetch('/config', { method: 'HEAD', cache: 'no-store' }).then(r => { const d = Date.parse(r.headers.get('date') || ''); if (d && Math.abs(d - Date.now()) > 2000) OFF = d - Date.now(); }).catch(() => {});
  const now = () => (FORCE != null ? FORCE : (((Date.now() + OFF) % DAY_MS) + DAY_MS) % DAY_MS / DAY_MS);
  const cur = { top: C('#fff'), hor: C('#fff'), hemi: C('#fff'), gnd: C('#fff'), sun: C('#fff'), disc: C('#fff'), hi: 1, si: 1, el: 0, az: 0, star: 0, glow: 0 }, day = KEYS[1];
  const dir = new V3(), light = new V3(), tmp = C('#fff');
  const sample = (t) => { let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++; const a = KEYS[i], b = KEYS[i + 1], k0 = (t - a.t) / Math.max(1e-6, b.t - a.t), k = k0 * k0 * (3 - 2 * k0);
    ['top', 'hor', 'hemi', 'gnd', 'sun', 'disc'].forEach(n => cur[n].copy(a[n]).lerp(b[n], k)); ['hi', 'si', 'el', 'az', 'star', 'glow'].forEach(n => { cur[n] = a[n] + (b[n] - a[n]) * k; }); };
  const phaseName = (t) => (t < 0.5 ? 'day' : t < 0.625 ? 'dusk' : t < 0.875 ? 'night' : 'dawn');
  const tick = (dt, cam, lob, view) => {
    const t = now(); sample(t);
    // 大廳在室內：開著燈，只跟著外面變一半
    const L = lob ? 0.5 : 0, mix = (c, d) => c.clone().lerp(d, L);
    if (hemi) { hemi.color.copy(mix(cur.hemi, day.hemi)); hemi.groundColor.copy(mix(cur.gnd, day.gnd)); hemi.intensity = cur.hi + (day.hi - cur.hi) * L; }
    sun.color.copy(mix(cur.sun, day.sun)); sun.intensity = cur.si + (day.si - cur.si) * L;
    dir.set(Math.cos(cur.el) * Math.sin(cur.az), Math.sin(cur.el), Math.cos(cur.el) * Math.cos(cur.az));
    const le = Math.max(0.36, cur.el); light.set(Math.cos(le) * Math.sin(cur.az), Math.sin(le), Math.cos(le) * Math.cos(cur.az));   // 影子用的光：太陽很低的時候影子別拉到無限長
    dome.position.copy(cam.position); U.top.value.copy(cur.top); U.hor.value.copy(cur.hor); U.sd.value.copy(dir); U.sc.value.copy(cur.disc); U.sg.value = Math.max(0, 1 - cur.el / 0.5) * (1 - cur.star);
    disc.position.copy(dir).multiplyScalar(170); disc.lookAt(0, 0, 0); disc.material.color.copy(cur.disc); halo.position.copy(disc.position); halo.material.color.copy(tmp.copy(cur.disc)); halo.material.opacity = 0.35 + 0.35 * (1 - Math.min(1, cur.el / 0.6));
    stars.material.opacity = cur.star; stars.visible = cur.star > 0.01;
    scene.fog.color.copy(cur.hor); scene.fog.near = 130 + (90 - 130) * view; scene.fog.far = 270 + (320 - 270) * view; { const f = Math.round(200 + 700 * view); if (camera.far !== f) { camera.far = f; camera.updateProjectionMatrix(); } }   // 坐在山丘上：看得到很遠的海平線
    const gl = lob ? 0 : cur.glow; SKY_GLOWS.forEach(s => { s.visible = gl > 0.02; s.material.opacity = gl * s.max; });
    if (!lob) scene.background = null;
    return t;
  };
  return { tick, light, dir, cur, force: (t) => { FORCE = t == null ? null : ((+t % 1) + 1) % 1; }, info: () => { const t = now(); return { t, phase: phaseName(t), el: cur.el, az: cur.az, star: cur.star, glow: cur.glow, hi: cur.hi, si: cur.si, fog: [scene.fog.near, scene.fog.far] }; }, dome };
}

// ---- 看夕陽的小山丘：前院最西邊，一張長椅面向西邊；往西看是海和遠山，太陽從那裡落下 ----
function makeHill(WALLS, ROUNDS) {
  const HC = { x: -60, z: 42 }, R = 20, HH = 10, G = new THREE.Group(); scene.add(G);
  const h = (x, z) => { const d = Math.hypot(x - HC.x, z - HC.z); if (d >= R) return 0; const u = 1 - d / R; return HH * u * u * (3 - 2 * u); };
  // 山丘本體：一塊隆起的草地，貼圖跟地面對齊，邊緣看不出接縫
  { const L = R * 2 + 2, geo = new THREE.PlaneGeometry(L, L, 48, 48); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + HC.x, z = p.getZ(i) + HC.z; p.setY(i, h(x, z)); } geo.computeVertexNormals();
    const fm = A.floor.material, m = fm.clone(); if (fm.map) { m.map = fm.map.clone(); m.map.repeat.set(L / 7, L / 7); m.map.offset.set(((HC.x - L / 2 + 200) / 7) % 1, ((200 - HC.z - L / 2) / 7) % 1); m.map.needsUpdate = true; }
    const hill = new THREE.Mesh(geo, m); hill.position.set(HC.x, 0.012, HC.z); hill.receiveShadow = true; hill.castShadow = true; G.add(hill); }
  // 長椅：在山頂偏西一點，面向西邊（夕陽那一邊）
  let GLINT = null, SEA = null; const SEA0 = new THREE.Color('#4f93c0'), SEAC = new THREE.Color(); const SEATS = [], BX = HC.x - 1.6, BZ = HC.z, BF = -Math.PI / 2;
  { const g = new THREE.Group(), WOOD = '#c98a52'; g.position.set(BX, h(BX, BZ), BZ); g.rotation.y = BF; G.add(g);
    part(g, new THREE.BoxGeometry(2.3, 0.12, 0.72), '#d79a61', { pos: [0, 0.55, 0], line: 0.022 });
    part(g, new THREE.BoxGeometry(2.3, 0.5, 0.1), WOOD, { pos: [0, 1.0, -0.36], rot: [-0.12, 0, 0], line: 0.022 });
    [[-1, -0.28], [1, -0.28], [-1, 0.28], [1, 0.28]].forEach(([a, b]) => part(g, new THREE.CylinderGeometry(0.06, 0.07, 0.75, 6), '#a8693f', { pos: [a, 0.2, b], line: 0.02 }));
    [-1, 1].forEach(a => part(g, new THREE.BoxGeometry(0.1, 0.6, 0.1), '#a8693f', { pos: [a, 0.85, -0.34], noLine: true }));
    WALLS.push({ x: BX, z: BZ, hx: 1.15, hz: 0.36, ry: BF });
    [-0.55, 0.55].forEach(lx => SEATS.push({ x: BX + lx * Math.cos(BF) + 0.2 * Math.sin(BF), z: BZ - lx * Math.sin(BF) + 0.2 * Math.cos(BF), f: BF, view: true })); }
  // 長椅後面一棵大樹、幾叢小花、兩顆石頭
  const lift = (fn) => { const n0 = scene.children.length; fn(); scene.children.slice(n0).forEach(o => { scene.remove(o); o.position.y += h(o.position.x, o.position.z) - 0.05; G.add(o); }); };
  lift(() => { roundTree(HC.x - 3, HC.z + 7.5, 2.3, PAL.leaf2); rock(HC.x + 4.5, HC.z + 3.2, 1.3); rock(HC.x - 3.4, HC.z - 4.6, 0.9); });
  ROUNDS.push({ x: HC.x - 3, z: HC.z + 7.5, r: 0.75 }, { x: HC.x + 4.5, z: HC.z + 3.2, r: 0.6 }, { x: HC.x - 3.4, z: HC.z - 4.6, r: 0.45 });
  { const r = rnd(808); lift(() => { for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = 2 + r() * 8; flower(HC.x + Math.cos(a) * d, HC.z + Math.sin(a) * d); } }); }
  // 往山丘的踏腳石：從前院的小路那邊一路排過來
  { const r = rnd(41), list = []; for (let i = 0; i <= 14; i++) { const k = i / 14, x = -14 + (HC.x + 17 - -14) * k + (r() - 0.5) * 1.2, z = 28 + (HC.z - 2 - 28) * k + Math.sin(k * 3) * 2.5; list.push([x, z]); }
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 0.78, 0.07, 9), mat('#e9dcb8'), list.length), o = new THREE.Object3D();
    list.forEach(([x, z], i) => { o.position.set(x, 0.035 + h(x, z), z); o.rotation.set(0, r() * 3, 0); o.scale.set(0.7 + r() * 0.3, 1, 0.55 + r() * 0.25); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.receiveShadow = true; G.add(im); }
  // 山丘往西：沙灘、海，兩邊遠遠的山（只放景色，不放假的房子；以後村子真的蓋到這裡，看到的就是真的村子）
  {
    // 海：淡淡的浪紋
    const WAVES = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rnd(91); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
      x.lineCap = 'round'; for (let i = 0; i < 70; i++) { const y = r() * 256, x0 = r() * 256, w = 10 + r() * 40; x.strokeStyle = r() < 0.5 ? 'rgba(40,80,120,0.16)' : 'rgba(255,255,255,0.9)'; x.lineWidth = 1.5 + r() * 2; x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + w / 2, y - 3, x0 + w, y); x.stroke(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(900 / 14, 1400 / 14); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 1400), new THREE.MeshBasicMaterial({ color: '#5a9cc4', map: WAVES, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); sea.rotation.x = -Math.PI / 2; sea.position.set(-556, 0.22, 40); SEA = sea; sea.receiveShadow = true; G.add(sea);   // 一路鋪到地平線，不吃霧：海和天在遠方接成一條線
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(14, 520), mat('#f2e2b4')); sand.rotation.x = -Math.PI / 2; sand.position.set(-100, 0.26, 40); G.add(sand);
    // 海面上往太陽那邊的一條碎光（傍晚最亮）
    const gt = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d'), r = rnd(55); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 512);
      for (let i = 0; i < 260; i++) { const y = r() * 512, w = 4 + r() * 22 * (1 - Math.abs(r() - 0.5)), a = 0.35 + r() * 0.65; x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(32 - w / 2 + (r() - 0.5) * 30 * (y / 512), y, w, 1 + r() * 2); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    GLINT = new THREE.Mesh(new THREE.PlaneGeometry(26, 520), new THREE.MeshBasicMaterial({ map: gt, color: '#ffb070', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    GLINT.rotation.set(-Math.PI / 2, 0, Math.PI / 2); GLINT.position.set(-366, 0.6, BZ); G.add(GLINT);
    // 兩邊遠遠的山，把海和夕陽夾在中間
    [[-175, -95, 50, 20, 40, '#9fbf63'], [-185, 185, 56, 22, 44, '#a9c267']].forEach(([x, z, sx, sy, sz, col]) => { const m = new THREE.Mesh(sph(1, 24, 12), mat(col)); m.position.set(x, 0, z); m.scale.set(sx, sy, sz); G.add(m); }); }
  // 兩個人以上一起坐在這張長椅上：身邊慢慢飄起小光點
  const SP = [], spG = new THREE.Group(); G.add(spG);
  { const r = rnd(7); for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: i % 3 ? '#ffe79a' : '#ffc4d8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.scale.setScalar(0.35 + r() * 0.25); spG.add(s); SP.push({ s, a: r() * Math.PI * 2, d: 0.6 + r() * 1.6, ph: r(), sp: 0.12 + r() * 0.1 }); } }
  spG.position.set(BX + 0.3, h(BX, BZ), BZ);
  let on = 0;
  const tick = (dt, n, sky) => { if (SEA && sky) SEA.material.color.copy(SEAC.copy(SEA0).lerp(sky.top, 0.3).lerp(sky.hor, 0.12).multiplyScalar(0.45 + 0.55 * Math.min(1, sky.hi / 1.9) * Math.min(1, 0.4 + sky.si / 1.8)));   // 海的顏色跟著天色
    if (GLINT && sky) { GLINT.material.color.copy(sky.disc); GLINT.material.opacity = Math.max(0, 1 - Math.abs(sky.el - 0.12) / 0.45) * (1 - sky.star * 0.85) * 0.9; } on += ((n >= 2 ? 1 : 0) - on) * Math.min(1, dt * 0.8); spG.visible = on > 0.01;
    if (spG.visible) SP.forEach(q => { q.ph = (q.ph + dt * q.sp) % 1; const y = 0.6 + q.ph * 2.6; q.s.position.set(Math.cos(q.a + q.ph * 2) * q.d, y, Math.sin(q.a + q.ph * 2) * q.d * 1.4); q.s.material.opacity = on * Math.sin(q.ph * Math.PI) * 0.9; });
  };
  const isView = (x, z) => Math.hypot(x - BX, z - BZ) < 1.4;
  return { G, h, SEATS, tick, isView, BENCH: { x: BX, z: BZ, f: BF }, info: () => ({ x: HC.x, z: HC.z, top: HH, bench: { x: BX, z: BZ, y: h(BX, BZ) }, spark: on }) };
}
