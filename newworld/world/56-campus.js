// ===== 夜間部學院的校區（`makeCampus`，由 `60-play.js` 在長草之前呼叫）=====
// 前院西南邊一整區，紅磚圍牆圍起來：東邊是校門，中間是中庭噴泉，最北邊是大講堂和鐘樓（鏡頭從東南往西北看，所以高的東西放北邊和西邊、正面朝南或朝東）；三個學舍在西邊和東北邊：藥草溫室和藥草園、契約書庫、鍊金工坊
// 底是台灣老校園的紅磚拱廊，加一點魔法的東西：飄在半空的燈、噴泉上浮著的光球和星環、鐘樓上的星盤
// 不放寫字的牌子；校區裡沒有怪。重複的東西（磚柱、牆段、拱廊、燈）一批一起畫，省繪製次數
function makeCampus(WALLS, ROUNDS) {
  const X0 = -64, X1 = -2, Z0 = 30, Z1 = 104, GZ = 60, GW = 5.4, CT = { x: -32, z: 60 }, HALL = { x: -32, z: 39 }, PI = Math.PI, r = rnd(4127), G = new THREE.Group(); scene.add(G);
  const BRICK = '#b9583f', BRICK2 = '#a64b36', STONE = '#ece2cf', STONE2 = '#d9ccb4', ROOF = '#5f7f86', PATH = '#ecd9a8', TURF = '#cfdc8e', GLOW = '#ffe9a8';
  const brickT = (rx, ry) => tex(128, 128, (c, w, h) => { c.fillStyle = '#d9b9a0'; c.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { c.fillStyle = (i + j) % 3 ? BRICK : BRICK2; c.fillRect(i * 32 + (j % 2) * 16 + 1.5, j * 16 + 1.5, 29, 13); } }, [rx, ry]);
  const brickM = (rx, ry) => new THREE.MeshToonMaterial({ map: brickT(rx, ry), gradientMap: RAMP });
  const batch = (geo, material, list, shadow) => { const im = new THREE.InstancedMesh(geo, material, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((d, i) => { o.position.set(d.x, d.y || 0, d.z); o.rotation.set(d.rx || 0, d.ry || 0, d.rz || 0); o.scale.set(d.sx || d.s || 1, d.sy || d.s || 1, d.sz || d.s || 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (d.col) im.setColorAt(i, c.set(d.col)); });
    im.castShadow = !!shadow; im.receiveShadow = true; im.frustumCulled = false; G.add(im); return im; };
  const grp = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry || 0; G.add(g); return g; };
  const ground = (x, z, w, d, col, y, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col)); m.rotation.set(-PI / 2, 0, ry || 0); m.position.set(x, y, z); m.receiveShadow = true; G.add(m); return m; };
  const road = (x0, z0, x1, z1, w) => ground((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + w * 0.5, w, PATH, 0.022, -Math.atan2(z1 - z0, x1 - x0));
  const box = (x, z, hx, hz, ry) => WALLS.push({ x, z, hx, hz, ry: ry || 0 });

  // ---------- 地面：修過的草地、沙色的路、中庭的石板 ----------
  ground((X0 + X1) / 2, (Z0 + Z1) / 2, X1 - X0 - 0.4, Z1 - Z0 - 0.4, TURF, 0.012);
  road(2.2, 26.6, 3.4, 40, 3.2); road(3.4, 40, 3.4, GZ, 3.2); road(3.4, GZ, X1, GZ, 3.6);   // 前院的路走到底，沿著圍牆外面往南，從東邊的校門進來
  road(X0 + 9, CT.z, X1, CT.z, 3.6); road(CT.x, HALL.z + 6.5, CT.x, 92, 4.2); road(CT.x, 78, X0 + 12, 86, 3); road(CT.x, 78, X1 - 10, 86, 3);
  { const t = tex(256, 256, (c, w, h) => { c.fillStyle = STONE; c.fillRect(0, 0, w, h); c.strokeStyle = STONE2; c.lineWidth = 3; for (let k = 1; k <= 4; k++) { c.beginPath(); c.arc(128, 128, k * 30, 0, 7); c.stroke(); } for (let a = 0; a < 16; a++) { c.beginPath(); c.moveTo(128 + Math.cos(a * PI / 8) * 30, 128 + Math.sin(a * PI / 8) * 30); c.lineTo(128 + Math.cos(a * PI / 8) * 124, 128 + Math.sin(a * PI / 8) * 124); c.stroke(); }
      c.fillStyle = '#c9553f'; for (let a = 0; a < 8; a++) { c.beginPath(); c.arc(128 + Math.cos(a * PI / 4 + 0.39) * 105, 128 + Math.sin(a * PI / 4 + 0.39) * 105, 7, 0, 7); c.fill(); } });
    const m = new THREE.Mesh(new THREE.CircleGeometry(8.2, 48), new THREE.MeshToonMaterial({ map: t, gradientMap: RAMP })); m.rotation.x = -PI / 2; m.position.set(CT.x, 0.03, CT.z); m.receiveShadow = true; G.add(m); }
  ground(HALL.x, HALL.z + 7.6, 26, 3.4, STONE, 0.026);   // 大講堂前面的石板平台

  // ---------- 紅磚圍牆：每隔一段一根磚柱，柱頂一塊石板；北邊留校門 ----------
  const posts = [], caps = [], segs = [], side = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 4.4)), ry = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; posts.push({ x, z, y: 1.0 }); caps.push({ x, z, y: 2.06 }); }
    for (let i = 0; i < n; i++) segs.push({ x: x0 + (x1 - x0) * (i + 0.5) / n, z: z0 + (z1 - z0) * (i + 0.5) / n, y: 0.7, ry, sx: len / n });
    box((x0 + x1) / 2, (z0 + z1) / 2, len / 2 + 0.3, 0.32, ry); };
  side(X0, Z0, X1, Z0); side(X0, Z1, X1, Z1); side(X0, Z0, X0, Z1); side(X1, Z0, X1, GZ - GW / 2 - 0.9); side(X1, GZ + GW / 2 + 0.9, X1, Z1);
  batch(new THREE.BoxGeometry(0.72, 2.0, 0.72), brickM(1, 3), posts, true); batch(new THREE.BoxGeometry(0.92, 0.14, 0.92), mat(STONE), caps, false);
  batch(new THREE.BoxGeometry(1, 1.4, 0.34), brickM(5, 2), segs, true); batch(new THREE.BoxGeometry(1, 0.1, 0.46), mat(STONE), segs.map(s => Object.assign({}, s, { y: 1.45 })), false);

  // ---------- 一片有拱門的磚牆（校門和拱廊共用）----------
  const archGeo = (w, h, aw, spring, depth) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-aw / 2, 0); s.lineTo(-aw / 2, spring); s.absarc(0, spring, aw / 2, PI, 0, true); s.lineTo(aw / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -depth / 2); return g; };

  // ---------- 校門：磚拱門、石頭拱心、上面一座小山牆，兩邊各飄一盞燈 ----------
  const gate = grp(X1, GZ, PI / 2), lamps = [];
  { const gm = brickM(0.5, 0.5); part(gate, archGeo(GW + 3.6, 6.2, GW - 0.6, 3.1, 1.3), BRICK, { mat: gm, line: 0.05 });
    part(gate, new THREE.BoxGeometry(GW + 4.4, 0.3, 1.7), STONE, { pos: [0, 6.34, 0], line: 0.035 }); { const gs = new THREE.Shape(); gs.moveTo(-GW / 2 - 2.4, 0); gs.lineTo(0, 1.9); gs.lineTo(GW / 2 + 2.4, 0); gs.closePath(); const gg = new THREE.ExtrudeGeometry(gs, { depth: 1.9, bevelEnabled: false }); gg.translate(0, 0, -0.95); part(gate, gg, ROOF, { pos: [0, 6.49, 0], line: 0.04 }); }
    part(gate, new THREE.BoxGeometry(0.7, 0.9, 1.42), STONE, { pos: [0, 5.2, 0], line: 0.03 }); [-1, 1].forEach(k => part(gate, new THREE.BoxGeometry(1.9, 0.5, 1.6), STONE, { pos: [k * (GW / 2 + 0.85), 0.25, 0], line: 0.03 }));
    part(gate, new THREE.OctahedronGeometry(0.5, 0), '#f6d76a', { pos: [0, 9.1, 0], scale: [0.7, 1.2, 0.7], noLine: true, mat: basic('#ffe08a') });   // 門頂的星
    [-1, 1].forEach(k => { box(X1, GZ + k * (GW / 2 + 0.9), 0.75, 1.0); const l = new THREE.Group(); l.position.set(k * (GW / 2 + 1.0), 3.0, 1.6); gate.add(l); part(l, sph(0.26, 12, 9), GLOW, { noLine: true, shadow: false, mat: basic(GLOW) }); part(l, new THREE.TorusGeometry(0.36, 0.03, 6, 20), '#c9a45a', { rot: [PI / 2, 0, 0], noLine: true, shadow: false }); l.y0 = 3.0; l.ph = k; lamps.push(l); }); }

  // ---------- 中庭噴泉：石頭水池，中間的柱子上浮著一顆光球，外面兩圈星環慢慢轉；四張長椅 ----------
  const SEATS = [], ft = grp(CT.x, CT.z, 0), rings = [];
  { part(ft, new THREE.CylinderGeometry(3.1, 3.3, 0.6, 28), STONE, { pos: [0, 0.3, 0], line: 0.04 }); const w = new THREE.Mesh(new THREE.CircleGeometry(2.8, 28), new THREE.MeshBasicMaterial({ color: '#8fd0e6', transparent: true, opacity: 0.85 })); w.rotation.x = -PI / 2; w.position.y = 0.62; ft.add(w);
    part(ft, new THREE.CylinderGeometry(0.42, 0.6, 1.9, 10), STONE2, { pos: [0, 1.2, 0], line: 0.03 }); part(ft, new THREE.CylinderGeometry(1.15, 0.5, 0.3, 16), STONE, { pos: [0, 2.2, 0], line: 0.03 });
    const orb = part(ft, sph(0.5, 16, 12), GLOW, { pos: [0, 3.5, 0], noLine: true, shadow: false, mat: basic('#fff1c0') }); ft.orb = orb;
    [[0.95, 0.5, 0.2], [1.25, -0.35, 0.9]].forEach(q => { const rg = new THREE.Group(); rg.position.y = 3.5; rg.rotation.set(q[1], 0, q[2]); ft.add(rg); part(rg, new THREE.TorusGeometry(q[0], 0.035, 6, 36), '#c9a45a', { rot: [PI / 2, 0, 0], noLine: true, shadow: false }); for (let i = 0; i < 3; i++) part(rg, new THREE.OctahedronGeometry(0.1, 0), '#ffe08a', { pos: [Math.cos(i * 2.09) * q[0], 0, Math.sin(i * 2.09) * q[0]], noLine: true, shadow: false, mat: basic('#ffe08a') }); rings.push(rg); });
    ROUNDS.push({ x: CT.x, z: CT.z, r: 3.45 });
    [0.78, 2.36, 3.93, 5.5].forEach(a => { const bx = CT.x + Math.cos(a) * 6.3, bz = CT.z + Math.sin(a) * 6.3, ry = Math.atan2(CT.x - bx, CT.z - bz), b = grp(bx, bz, ry);
      part(b, new THREE.BoxGeometry(2.3, 0.14, 0.62), '#c98a52', { pos: [0, 0.5, 0], line: 0.022 }); part(b, new THREE.BoxGeometry(2.3, 0.5, 0.12), '#d79a61', { pos: [0, 0.95, -0.3], rot: [-0.14, 0, 0], line: 0.022 }); [-0.95, 0.95].forEach(lx => part(b, new THREE.BoxGeometry(0.14, 0.5, 0.6), '#8a8f96', { pos: [lx, 0.25, 0], noLine: true }));
      box(bx, bz, 1.15, 0.36, ry); [-0.55, 0.55].forEach(lx => SEATS.push({ x: bx + lx * Math.cos(ry) + 0.2 * Math.sin(ry), z: bz - lx * Math.sin(ry) + 0.2 * Math.cos(ry), f: ry })); }); }

  // ---------- 大講堂和鐘樓：紅磚大屋，正面一排拱廊，中間一座鐘樓，鐘面是星盤，塔頂一圈會轉的星環 ----------
  const hall = grp(HALL.x, HALL.z, 0), HW = 26, HD = 8, HH = 6.4, TW = 5.2, TH = 17;   // 正面朝南，對著中庭
  { part(hall, new THREE.BoxGeometry(HW, HH, HD), BRICK, { pos: [0, HH / 2, -1.2], mat: brickM(13, 3.2), line: 0.05 });
    const rf = new THREE.Shape(); rf.moveTo(-HD / 2 - 0.8, 0); rf.lineTo(0, 3.0); rf.lineTo(HD / 2 + 0.8, 0); rf.closePath(); const rg = new THREE.ExtrudeGeometry(rf, { depth: HW + 1.2, bevelEnabled: false }); rg.translate(0, 0, -(HW + 1.2) / 2); part(hall, rg, ROOF, { pos: [0, HH, -1.2], rot: [0, PI / 2, 0], line: 0.05 });
    // 拱廊：八個拱，中間兩個讓給鐘樓
    const ag = archGeo(2.6, 4.4, 1.9, 2.3, 0.6), am = brickM(0.35, 0.35), ar = []; for (let i = 0; i < 10; i++) { const x = -HW / 2 + 1.3 + i * 2.6; if (Math.abs(x) < TW / 2 + 0.2) continue; ar.push({ x: HALL.x + x, z: HALL.z + 4.3, y: 0, ry: 0 }); }
    batch(ag, am, ar, true); part(hall, new THREE.BoxGeometry(HW, 0.3, 2.2), STONE, { pos: [0, 4.55, 3.4], line: 0.035 });
    const wn = []; for (let i = 0; i < 8; i++) { const x = -HW / 2 + 2.2 + i * 3.08; if (Math.abs(x) < TW / 2 + 0.6) continue; wn.push({ x: HALL.x + x, z: HALL.z + 2.86, y: 2.6 }); } batch(new THREE.BoxGeometry(1.1, 1.9, 0.12), basic('#ffe9a8'), wn, false);   // 亮著燈的窗
    // 鐘樓
    part(hall, new THREE.BoxGeometry(TW, TH, TW), BRICK, { pos: [0, TH / 2, 2.2], mat: brickM(2.6, 8.5), line: 0.06 }); part(hall, archGeo(TW + 0.1, 4.6, 2.4, 2.4, 0.4), BRICK2, { pos: [0, 0, 4.85], mat: brickM(0.3, 0.3), noLine: true });
    part(hall, new THREE.BoxGeometry(TW + 0.7, 0.35, TW + 0.7), STONE, { pos: [0, TH - 4.6, 2.2], line: 0.035 }); part(hall, new THREE.BoxGeometry(TW + 0.7, 0.35, TW + 0.7), STONE, { pos: [0, TH + 0.17, 2.2], line: 0.035 });
    part(hall, new THREE.CylinderGeometry(0.05, TW * 0.78, 4.6, 4, 1), ROOF, { pos: [0, TH + 2.6, 2.2], rot: [0, PI / 4, 0], line: 0.05 });
    const dial = tex(256, 256, (c, w, h) => { c.fillStyle = '#243152'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.strokeStyle = '#e9c46a'; c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 116, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(128, 128, 78, 0, 7); c.stroke(); c.beginPath(); c.arc(150, 112, 52, 0, 7); c.stroke();
      c.fillStyle = '#e9c46a'; for (let a = 0; a < 12; a++) { const x = 128 + Math.cos(a * PI / 6) * 98, y = 128 + Math.sin(a * PI / 6) * 98; c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x + 5, y); c.lineTo(x, y + 9); c.lineTo(x - 5, y); c.fill(); } c.fillStyle = '#fff6d8'; [[80, 90], [170, 160], [110, 170], [160, 70], [70, 140]].forEach(p => { c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fill(); }); });
    const dm = new THREE.MeshBasicMaterial({ map: dial, transparent: true }), hands = []; [[0, 2.2 + TW / 2 + 0.06, 0], [TW / 2 + 0.06, 2.2, PI / 2], [-TW / 2 - 0.06, 2.2, -PI / 2], [0, 2.2 - TW / 2 - 0.06, PI]].forEach(q => { const d = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), dm); d.position.set(q[0], TH - 2.2, q[1]); d.rotation.y = q[2]; hall.add(d);
      const hg = new THREE.Group(); hg.position.copy(d.position); hg.rotation.y = q[2]; hall.add(hg); const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.03), basic('#fff1c0')); h1.geometry.translate(0, 0.65, 0.04); hg.add(h1); const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.03), basic('#e9c46a')); h2.geometry.translate(0, 0.42, 0.05); hg.add(h2); hands.push([h1, h2]); });
    hall.hands = hands; const top = new THREE.Group(); top.position.set(0, TH + 5.6, 2.2); hall.add(top); part(top, sph(0.42, 12, 9), GLOW, { noLine: true, shadow: false, mat: basic('#fff1c0') }); const tr = new THREE.Group(); tr.rotation.set(0.5, 0, 0.3); top.add(tr); part(tr, new THREE.TorusGeometry(1.25, 0.04, 6, 36), '#c9a45a', { rot: [PI / 2, 0, 0], noLine: true, shadow: false }); for (let i = 0; i < 4; i++) part(tr, new THREE.OctahedronGeometry(0.13, 0), '#ffe08a', { pos: [Math.cos(i * PI / 2) * 1.25, 0, Math.sin(i * PI / 2) * 1.25], noLine: true, shadow: false, mat: basic('#ffe08a') }); rings.push(tr);
    box(HALL.x, HALL.z - 1.2, HW / 2 + 0.2, HD / 2 + 0.2); box(HALL.x, HALL.z + 2.2, TW / 2 + 0.2, TW / 2 + 0.2); for (let i = 0; i < 11; i++) { const x = -HW / 2 + i * 2.6; if (Math.abs(x) > TW / 2) ROUNDS.push({ x: HALL.x + x, z: HALL.z + 4.3, r: 0.4 }); } }

  // ---------- 路邊飄著的燈、樹籬、幾棵樹；練習草地上三個木人樁 ----------
  const glow = [], rim = []; [[CT.x - 2.8, 50], [CT.x + 2.8, 50], [CT.x - 2.8, 71], [CT.x + 2.8, 71], [CT.x - 2.8, 84], [CT.x + 2.8, 84], [-44, CT.z - 2.5], [-52, CT.z + 2.5], [-20, CT.z + 2.5], [-12, CT.z - 2.5], [-6, CT.z + 2.5], [-43, 81], [-21, 81]].forEach(([x, z], i) => { glow.push({ x, z, y: 2.5, s: 0.2 }); rim.push({ x, z, y: 2.5, rx: PI / 2, s: 1 }); });
  const gl = batch(GEO_S(), basic(GLOW), glow, false), rm = batch(new THREE.TorusGeometry(0.29, 0.025, 5, 16), mat('#c9a45a'), rim, false);
  const hedge = []; for (let x = X0 + 3; x < X1 - 2; x += 2.3) { if (Math.abs(x - HALL.x) > 15) hedge.push({ x, z: Z0 + 1.5, y: 0.5, sx: 1.25 + r() * 0.2, sy: 0.7 + r() * 0.15, sz: 0.8, col: r() < 0.5 ? '#9fbe62' : '#aecb6c' }); hedge.push({ x, z: Z1 - 1.5, y: 0.5, sx: 1.25 + r() * 0.2, sy: 0.7 + r() * 0.15, sz: 0.8, col: r() < 0.5 ? '#9fbe62' : '#aecb6c' }); }
  batch(sph(0.9, 10, 7), mat('#ffffff'), hedge, true);
  { const n = scene.children.length; [[-58, 36, 1.9, '#b9d26c'], [-6, 74, 1.7, '#c4d870'], [-60, 72, 2.0, '#a9c964'], [-6, 97, 1.8, '#b9d26c'], [-56, 99, 1.5, '#f0b25a'], [-44, 73, 1.6, '#c4d870'], [-4.6, 52, 1.6, '#f0b25a']].forEach(([x, z, s, c]) => { roundTree(x, z, s, c); ROUNDS.push({ x, z, r: 0.3 * s }); }); for (let i = n; i < scene.children.length; i++) { G.add(scene.children[i]); i--; } }
  [[-14, 84], [-10.5, 87], [-15, 89.5]].forEach(([x, z], i) => { const d = grp(x, z, i * 0.9); part(d, new THREE.CylinderGeometry(0.1, 0.13, 1.5, 8), '#a8693f', { pos: [0, 0.75, 0], line: 0.022 }); part(d, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), '#e3c58f', { pos: [0, 1.25, 0], line: 0.025 }); part(d, sph(0.26, 10, 8), '#e3c58f', { pos: [0, 1.95, 0], line: 0.022 }); part(d, new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), '#a8693f', { pos: [0, 1.4, 0], rot: [0, 0, PI / 2], noLine: true }); ROUNDS.push({ x, z, r: 0.4 }); });

  // ---------- 三個學舍（都只有外觀，不能進去；正面朝東或朝南，鏡頭才看得到）----------
  // 轉了四分之一圈的房子：自己的 +z（正面）朝世界的東邊，自己的 -x 朝南
  const east = (g, lx, lz) => ({ x: g.position.x + lz, z: g.position.z - lx });
  const gable = (w, d, h, over) => { const s = new THREE.Shape(); s.moveTo(-d / 2 - over, 0); s.lineTo(0, h); s.lineTo(d / 2 + over, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w + over * 2, bevelEnabled: false }); g.translate(0, 0, -(w + over * 2) / 2); g.rotateY(PI / 2); return g; };

  // 毒與藥：藥草溫室。矮磚座、玻璃牆、圓拱的玻璃屋頂、白色的鐵架，裡面種滿東西；北邊是一畦一畦的藥草園
  const GH = grp(-59, 60, PI / 2), spore = [];
  { const W = 12, D = 6.4, IRON = '#f6f1e2', glass = new THREE.MeshToonMaterial({ color: '#cdeedd', transparent: true, opacity: 0.42, gradientMap: RAMP, depthWrite: false });
    part(GH, new THREE.BoxGeometry(W, 0.9, D), BRICK, { pos: [0, 0.45, 0], mat: brickM(6, 0.5), line: 0.04 }); part(GH, new THREE.BoxGeometry(W + 0.3, 0.14, D + 0.3), STONE, { pos: [0, 0.97, 0], line: 0.03 });
    batch(new THREE.BoxGeometry(D - 0.2, 2.5, W - 0.2), glass, [{ x: -59, z: 60, y: 2.29 }], false).renderOrder = 3;
    { const rg = new THREE.CylinderGeometry(D / 2 - 0.1, D / 2 - 0.1, W - 0.2, 18, 1, false, 0, PI); rg.rotateX(PI / 2); batch(rg, glass, [{ x: -59, z: 60, y: 3.54, rz: PI / 2 }], false).renderOrder = 3; }
    for (let i = 0; i <= 6; i++) { const x = -W / 2 + 0.06 + i * (W - 0.12) / 6; [-1, 1].forEach(k => part(GH, new THREE.BoxGeometry(0.13, 2.5, 0.13), IRON, { pos: [x, 2.29, k * (D / 2 - 0.06)], noLine: true })); part(GH, new THREE.TorusGeometry(D / 2 - 0.08, 0.065, 5, 14, PI), IRON, { pos: [x, 3.54, 0], rot: [0, PI / 2, 0], noLine: true }); }
    [-1, 1].forEach(k => part(GH, new THREE.BoxGeometry(W, 0.13, 0.13), IRON, { pos: [0, 3.54, k * (D / 2 - 0.06)], noLine: true })); part(GH, new THREE.BoxGeometry(W + 0.5, 0.16, 0.16), IRON, { pos: [0, 3.54 + D / 2 - 0.06, 0], line: 0.02 });
    [-1, 1].forEach(k => { part(GH, new THREE.BoxGeometry(0.13, 2.5, 0.13), IRON, { pos: [k * (W / 2 - 0.06), 2.29, 0], noLine: true }); part(GH, new THREE.BoxGeometry(0.13, 0.13, D), IRON, { pos: [k * (W / 2 - 0.06), 2.2, 0], noLine: true }); });
    part(GH, new THREE.BoxGeometry(2.0, 3.0, 0.3), '#7fae8c', { pos: [0, 1.5, D / 2 + 0.05], line: 0.03 }); part(GH, new THREE.BoxGeometry(1.5, 2.5, 0.34), '#e9f6ec', { pos: [0, 1.4, D / 2 + 0.06], noLine: true, mat: basic('#eafff0') }); part(GH, new THREE.BoxGeometry(2.6, 0.2, 1.2), STONE, { pos: [0, 0.1, D / 2 + 0.7], line: 0.025 });
    part(GH, new THREE.OctahedronGeometry(0.3, 0), '#9ff0d0', { pos: [0, 3.54 + D / 2 + 0.5, 0], scale: [0.7, 1.3, 0.7], noLine: true, shadow: false, mat: basic('#b6ffe0') });
    // 溫室裡的植物：隔著玻璃看得到一團一團的葉子和幾朵會發光的花
    const leaf = [], bloom = [], LC = ['#7fb65a', '#5fa56a', '#9ccf68', '#4f9a74'], BC = ['#c79af0', '#f29ac0', '#9ff0d0', '#ffe08a'];
    for (let i = 0; i < 22; i++) { const p = east(GH, (r() - 0.5) * (W - 1.6), (r() - 0.5) * (D - 1.6)), s = 0.5 + r() * 0.55; leaf.push({ x: p.x, z: p.z, y: 1.3 + r() * 1.5, sx: s, sy: s * (0.8 + r() * 0.6), sz: s, col: LC[i % 4] }); if (i % 2) bloom.push({ x: p.x + (r() - 0.5) * 0.5, z: p.z + (r() - 0.5) * 0.5, y: 2.3 + r() * 1.3, s: 0.16 + r() * 0.1, col: BC[i % 4] }); }
    [[-3.6, 0.4], [3.2, -0.5]].forEach(([lx, lz]) => { const p = east(GH, lx, lz); leaf.push({ x: p.x, z: p.z, y: 4.3, sx: 1.5, sy: 1.1, sz: 1.5, col: '#5fa56a' }); });
    // 藥草園：三畦木框的苗床，種藥草，也種幾株有毒的紫花和會發光的菇
    const bed = [], soil = []; [[-55, 45.2], [-55, 48.4], [-55, 51.6]].forEach(([x, z], j) => { bed.push({ x, z, y: 0.22, sx: 11, sy: 0.44, sz: 1.9 }); soil.push({ x, z, y: 0.42, sx: 10.6, sy: 0.1, sz: 1.5 }); box(x, z, 5.6, 1.0);
      for (let i = 0; i < 12; i++) { const px = x - 4.8 + i * 0.87 + (r() - 0.5) * 0.2, pz = z + (r() - 0.5) * 0.7, k = (i + j * 2) % 5, s = 0.3 + r() * 0.2; leaf.push({ x: px, z: pz, y: 0.62 + s * 0.5, sx: s, sy: s * (k === 3 ? 1.7 : 1), sz: s, col: LC[(i + j) % 4] });
        if (k === 1 || k === 4) bloom.push({ x: px, z: pz, y: 0.85 + s * (k === 4 ? 1.9 : 1.1), s: 0.13 + r() * 0.06, col: BC[(i + j) % 4] }); if (k === 4) spore.push({ x: px, z: pz, y: 1.9 + r() * 0.9, s: 0.055, ph: r() * 6 }); } });
    batch(new THREE.BoxGeometry(1, 1, 1), mat('#b98a5c'), bed, true); batch(new THREE.BoxGeometry(1, 1, 1), mat('#7a5a44'), soil, false); batch(sph(1, 9, 7), mat('#ffffff'), leaf, false); batch(sph(1, 8, 6), basic('#ffffff'), bloom, false);
    // 苗床旁邊：一口石臼和一個澆水的木桶
    const mo = grp(-47.6, 48.4, 0); part(mo, new THREE.CylinderGeometry(0.62, 0.46, 0.8, 12), STONE2, { pos: [0, 0.4, 0], line: 0.028 }); part(mo, new THREE.CylinderGeometry(0.5, 0.5, 0.06, 12), '#8fbf7a', { pos: [0, 0.79, 0], noLine: true }); part(mo, new THREE.CylinderGeometry(0.07, 0.1, 1.1, 6), '#a8693f', { pos: [0.18, 1.05, 0], rot: [0, 0, -0.35], line: 0.02 }); ROUNDS.push({ x: -47.6, z: 48.4, r: 0.7 });
    const bk = grp(-47.8, 45.4, 0); part(bk, new THREE.CylinderGeometry(0.5, 0.42, 0.75, 12), '#b98a5c', { pos: [0, 0.38, 0], line: 0.026 }); part(bk, new THREE.CylinderGeometry(0.44, 0.44, 0.05, 12), '#8fd0e6', { pos: [0, 0.72, 0], noLine: true, mat: basic('#9bd8ea') }); ROUNDS.push({ x: -47.8, z: 45.4, r: 0.6 });
    box(-59, 60, D / 2 + 0.25, W / 2 + 0.25); road(-55, CT.z, -52, 53.4, 2.2); road(-52, 53.4, -48.2, 53.4, 2.2); road(-48.6, 53.4, -48.6, 44, 2.0); }
  const sp = spore.length ? batch(sph(1, 6, 5), basic('#b6ffe0'), spore, false) : null;

  // 封印與契約：契約書庫。八角的石塔、靛藍的尖頂、細長亮著的窗，塔頂外面一圈書慢慢飄著轉；門口地上一個會轉的封印陣
  const LIB = grp(-11, 39.6, 0), INDIGO = '#44528a', books = [], LR = 4.7, LH = 8.6;
  { part(LIB, new THREE.CylinderGeometry(LR, LR + 0.25, LH, 8), STONE, { pos: [0, LH / 2, 0], rot: [0, PI / 8, 0], line: 0.05 }); part(LIB, new THREE.CylinderGeometry(LR + 0.45, LR + 0.5, 1.1, 8), BRICK, { pos: [0, 0.55, 0], rot: [0, PI / 8, 0], mat: brickM(8, 0.6), line: 0.04 });
    part(LIB, new THREE.CylinderGeometry(LR + 0.5, LR + 0.3, 0.36, 8), STONE2, { pos: [0, LH + 0.18, 0], rot: [0, PI / 8, 0], line: 0.035 }); part(LIB, new THREE.ConeGeometry(LR + 0.75, 5.0, 8), INDIGO, { pos: [0, LH + 2.86, 0], rot: [0, PI / 8, 0], line: 0.05 });
    part(LIB, new THREE.OctahedronGeometry(0.36, 0), '#ffe08a', { pos: [0, LH + 5.9, 0], scale: [0.7, 1.3, 0.7], noLine: true, shadow: false, mat: basic('#ffe08a') });
    const ap = (LR + 0.06) * Math.cos(PI / 8) + 0.04; [1, 2, 7, 6].forEach(k => { const a = k * PI / 4, w = new THREE.Group(); w.position.set(Math.sin(a) * ap, 0, Math.cos(a) * ap); w.rotation.y = a; LIB.add(w); part(w, new THREE.BoxGeometry(1.0, 3.6, 0.16), STONE2, { pos: [0, 5.0, 0], noLine: true }); part(w, new THREE.BoxGeometry(0.62, 3.1, 0.2), GLOW, { pos: [0, 5.0, 0.02], noLine: true, shadow: false, mat: basic(GLOW) }); part(w, new THREE.BoxGeometry(0.62, 0.08, 0.24), STONE2, { pos: [0, 5.3, 0.02], noLine: true }); });
    part(LIB, new THREE.CircleGeometry(0.8, 20), GLOW, { pos: [0, 6.9, ap + 0.06], noLine: true, shadow: false, mat: basic(GLOW) }); part(LIB, new THREE.TorusGeometry(0.82, 0.09, 6, 20), STONE2, { pos: [0, 6.9, ap + 0.06], noLine: true });
    // 門廊：石拱門、深色木門、靛藍的小山牆
    part(LIB, archGeo(4.0, 4.4, 2.2, 2.3, 1.5), STONE, { pos: [0, 0, ap + 0.7], line: 0.04 }); part(LIB, new THREE.BoxGeometry(2.3, 3.5, 0.2), '#5d4a3c', { pos: [0, 1.75, ap + 0.25], noLine: true }); part(LIB, new THREE.BoxGeometry(0.08, 3.3, 0.24), '#3f3128', { pos: [0, 1.7, ap + 0.26], noLine: true }); [-1, 1].forEach(k => part(LIB, sph(0.09, 8, 6), '#e9c46a', { pos: [k * 0.2, 1.7, ap + 0.4], noLine: true }));
    part(LIB, gable(1.7, 4.0, 1.5, 0.3).rotateY(PI / 2), INDIGO, { pos: [0, 4.4, ap + 0.7], line: 0.04 }); part(LIB, new THREE.BoxGeometry(3.4, 0.18, 1.3), STONE2, { pos: [0, 0.09, ap + 2.0], line: 0.025 });
    [-1, 1].forEach(k => { const l = new THREE.Group(); l.position.set(k * 2.9, 2.7, ap + 1.7); LIB.add(l); part(l, sph(0.24, 12, 9), '#bcd2ff', { noLine: true, shadow: false, mat: basic('#cfe0ff') }); part(l, new THREE.TorusGeometry(0.34, 0.028, 6, 20), '#c9a45a', { rot: [PI / 2, 0, 0], noLine: true, shadow: false }); l.y0 = 2.7; l.ph = k * 2 + 3; lamps.push(l); });
    const BKC = ['#b9583f', '#44528a', '#5f8f6a', '#e9c46a', '#8a5aa8', '#ece2cf']; for (let i = 0; i < 9; i++) books.push({ a: i * PI * 2 / 9, rad: 6.4 + (i % 3) * 0.5, y: LH + 0.8 + (i % 4) * 0.75, ph: i * 1.3, col: BKC[i % 6] });
    ROUNDS.push({ x: -11, z: 39.6, r: LR + 0.6 }); box(-11, 39.6 + ap + 0.8, 2.1, 0.9); road(-11, CT.z, -11, 46.6, 2.6); }
  const bkM = batch(new THREE.BoxGeometry(0.72, 0.18, 0.52), mat('#ffffff'), books.map(b => ({ x: -11, z: 39.6, y: b.y, col: b.col })), false);
  const seal = new THREE.Mesh(new THREE.CircleGeometry(3.0, 40), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#7f9cff'; c.lineWidth = 5; c.beginPath(); c.arc(128, 128, 120, 0, 7); c.stroke(); c.lineWidth = 2.5; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke(); c.beginPath(); c.arc(128, 128, 58, 0, 7); c.stroke();
    c.strokeStyle = '#ffe08a'; c.lineWidth = 3; [0, 1].forEach(q => { c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + q * PI / 4, x = 128 + Math.cos(a) * 104, y = 128 + Math.sin(a) * 104; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); c.stroke(); });
    c.fillStyle = '#ffe08a'; for (let a = 0; a < 8; a++) { const x = 128 + Math.cos(a * PI / 4) * 81, y = 128 + Math.sin(a * PI / 4) * 81; c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 5, y); c.lineTo(x, y + 8); c.lineTo(x - 5, y); c.fill(); } c.beginPath(); c.arc(128, 128, 9, 0, 7); c.fill(); }) }));
  seal.rotation.x = -PI / 2; seal.position.set(-11, 0.04, 51.2); G.add(seal);

  // 鍊金與附魔：鍊金工坊。紅磚工坊、高煙囪冒著淡紫的煙、門裡是爐火的光，牆上兩個銅齒輪咬著轉，門外一座銅蒸餾器和一張擺瓶子的工作檯
  const WS = grp(-58.4, 87, PI / 2), COPPER = '#cf8148', VERD = '#77bfa6', gears = [], puffs = [];
  { const W = 11, D = 7.6, H = 4.8; part(WS, new THREE.BoxGeometry(W, H, D), BRICK, { pos: [0, H / 2, 0], mat: brickM(5.5, 2.4), line: 0.05 }); part(WS, gable(W, D, 2.8, 0.6), '#6b5a66', { pos: [0, H, 0], line: 0.05 });
    part(WS, new THREE.BoxGeometry(1.7, 10.4, 1.7), BRICK2, { pos: [-3.4, 5.2, -1.6], mat: brickM(0.85, 5.2), line: 0.045 }); part(WS, new THREE.BoxGeometry(2.1, 0.3, 2.1), STONE, { pos: [-3.4, 10.5, -1.6], line: 0.03 }); part(WS, new THREE.CylinderGeometry(0.5, 0.62, 0.8, 10), COPPER, { pos: [-3.4, 11.0, -1.6], line: 0.03 });
    for (let i = 0; i < 4; i++) { const p = part(WS, sph(0.6, 9, 7), '#e6dcf5', { noLine: true, shadow: false, mat: basic('#e9defa') }); p.ph = i / 4; puffs.push(p); }
    // 正面：石框的大門，裡面是爐火的光；門上一扇圓窗
    part(WS, archGeo(4.2, 4.0, 2.8, 2.2, 0.5), STONE, { pos: [0.6, 0, D / 2 + 0.1], line: 0.035 }); part(WS, new THREE.BoxGeometry(3.0, 3.5, 0.1), '#ffb65e', { pos: [0.6, 1.75, D / 2 + 0.02], noLine: true, shadow: false, mat: basic('#ffb65e') }); part(WS, new THREE.BoxGeometry(1.5, 1.2, 0.12), '#ff8a3c', { pos: [0.6, 0.7, D / 2 + 0.04], noLine: true, shadow: false, mat: basic('#ff8f45') });
    part(WS, new THREE.BoxGeometry(3.4, 0.18, 1.3), STONE2, { pos: [0.6, 0.09, D / 2 + 0.8], line: 0.025 });
    const gear = (x, y, rad, n, col) => { const g = new THREE.Group(); g.position.set(x, y, D / 2 + 0.2); WS.add(g); part(g, new THREE.CylinderGeometry(rad, rad, 0.22, 20), col, { rot: [PI / 2, 0, 0], line: 0.03 }); for (let i = 0; i < n; i++) { const a = i * PI * 2 / n; part(g, new THREE.BoxGeometry(rad * 0.36, rad * 0.4, 0.2), col, { pos: [Math.cos(a) * rad * 1.1, Math.sin(a) * rad * 1.1, 0], rot: [0, 0, a + PI / 2], noLine: true }); }
      part(g, new THREE.CylinderGeometry(rad * 0.3, rad * 0.3, 0.3, 10), '#8a5a3a', { rot: [PI / 2, 0, 0], noLine: true }); gears.push(g); return g; };
    gear(-3.3, 3.1, 1.05, 10, COPPER).k = 0.5; gear(-1.55, 3.95, 0.62, 6, VERD).k = -0.5 * 10 / 6;
    // 朝南的側牆：兩扇亮著的窗和一條銅管
    [-1.9, 1.5].forEach(z => { part(WS, new THREE.BoxGeometry(0.16, 2.0, 1.5), STONE2, { pos: [-W / 2 - 0.02, 2.5, z], noLine: true }); part(WS, new THREE.BoxGeometry(0.2, 1.7, 1.2), GLOW, { pos: [-W / 2 - 0.03, 2.5, z], noLine: true, shadow: false, mat: basic('#ffd98a') }); });
    part(WS, new THREE.CylinderGeometry(0.11, 0.11, D - 0.6, 8), COPPER, { pos: [-W / 2 - 0.16, 4.1, 0], rot: [PI / 2, 0, 0], noLine: true });
    // 門外的銅蒸餾器：圓肚、長頸、一條彎管接到小罐子
    const st = new THREE.Group(); st.position.set(-3.6, 0, D / 2 + 2.3); WS.add(st); part(st, new THREE.CylinderGeometry(0.95, 1.05, 0.5, 12), STONE2, { pos: [0, 0.25, 0], line: 0.028 }); part(st, sph(1.0, 16, 12), COPPER, { pos: [0, 1.4, 0], line: 0.035 }); part(st, new THREE.CylinderGeometry(0.2, 0.42, 1.2, 10), COPPER, { pos: [0, 2.7, 0], line: 0.028 });
    part(st, new THREE.TorusGeometry(0.75, 0.1, 6, 12, PI), COPPER, { pos: [0.75, 3.25, 0], noLine: true }); part(st, new THREE.CylinderGeometry(0.1, 0.1, 1.9, 8), COPPER, { pos: [1.5, 2.3, 0], noLine: true }); part(st, new THREE.CylinderGeometry(0.42, 0.36, 0.9, 10), VERD, { pos: [1.5, 0.95, 0], line: 0.026 }); part(st, new THREE.CylinderGeometry(0.5, 0.5, 0.5, 10), STONE2, { pos: [1.5, 0.25, 0], line: 0.024 });
    part(st, new THREE.BoxGeometry(1.4, 0.5, 0.06), '#ff9a4a', { pos: [0, 0.3, 1.0], noLine: true, shadow: false, mat: basic('#ff9a4a') }); { const p = east(WS, -3.6, D / 2 + 2.3), q = east(WS, -2.1, D / 2 + 2.3); ROUNDS.push({ x: p.x, z: p.z, r: 1.15 }); ROUNDS.push({ x: q.x, z: q.z, r: 0.6 }); }
    // 工作檯：木桌上三個瓶子，一顆浮著慢慢轉的結晶
    const tb = new THREE.Group(); tb.position.set(4.3, 0, D / 2 + 1.7); WS.add(tb); part(tb, new THREE.BoxGeometry(2.4, 0.14, 1.0), '#c98a52', { pos: [0, 0.9, 0], line: 0.024 }); [[-1.05, -0.38], [1.05, -0.38], [-1.05, 0.38], [1.05, 0.38]].forEach(q => part(tb, new THREE.BoxGeometry(0.13, 0.84, 0.13), '#a8693f', { pos: [q[0], 0.42, q[1]], noLine: true }));
    [[-0.75, '#9ff0d0'], [-0.2, '#f29ac0'], [0.3, '#ffe08a']].forEach(([x, c], i) => { part(tb, sph(0.2, 10, 8), c, { pos: [x, 1.17, -0.1 + i * 0.1], noLine: true, shadow: false, mat: basic(c) }); part(tb, new THREE.CylinderGeometry(0.06, 0.08, 0.26, 8), '#eef4f6', { pos: [x, 1.42, -0.1 + i * 0.1], noLine: true }); });
    const cr = part(tb, new THREE.OctahedronGeometry(0.24, 0), '#bfe6ff', { pos: [0.85, 1.75, 0], scale: [0.7, 1.25, 0.7], noLine: true, shadow: false, mat: basic('#c8ecff') }); WS.cr = cr; { const p = east(WS, 4.3, D / 2 + 1.7); box(p.x, p.z, 0.6, 1.3); }
    box(-58.4, 87, D / 2 + 0.25, W / 2 + 0.25); }

  const o3 = new THREE.Object3D();
  return { G, SEATS, CT, GATE: { x: X1, z: GZ }, has: (x, z) => (x > X0 - 0.8 && x < X1 + 0.8 && z > Z0 - 0.8 && z < Z1 + 0.8) || (x > X1 && x < 6.5 && z > 26 && z < GZ + 3),
    tick: (t) => { rings.forEach((g, i) => { g.rotation.y = t * (i % 2 ? -0.5 : 0.35); }); ft.orb.position.y = 3.5 + Math.sin(t * 1.3) * 0.14; lamps.forEach(l => { l.position.y = l.y0 + Math.sin(t * 1.1 + l.ph) * 0.14; });
      glow.forEach((d, i) => { const y = d.y + Math.sin(t * 1.2 + i * 1.7) * 0.13; o3.position.set(d.x, y, d.z); o3.rotation.set(0, 0, 0); o3.scale.setScalar(d.s); o3.updateMatrix(); gl.setMatrixAt(i, o3.matrix); o3.rotation.set(PI / 2, 0, 0); o3.scale.setScalar(1); o3.updateMatrix(); rm.setMatrixAt(i, o3.matrix); }); gl.instanceMatrix.needsUpdate = true; rm.instanceMatrix.needsUpdate = true;
      if (sp) { spore.forEach((d, i) => { o3.position.set(d.x + Math.sin(t * 0.7 + d.ph) * 0.25, d.y + Math.sin(t * 0.9 + d.ph * 2) * 0.3, d.z + Math.cos(t * 0.6 + d.ph) * 0.25); o3.rotation.set(0, 0, 0); o3.scale.setScalar(d.s * (0.8 + 0.3 * Math.sin(t * 2 + d.ph))); o3.updateMatrix(); sp.setMatrixAt(i, o3.matrix); }); sp.instanceMatrix.needsUpdate = true; }
      books.forEach((b, i) => { const a = b.a + t * 0.22; o3.position.set(-11 + Math.sin(a) * b.rad, b.y + Math.sin(t * 0.9 + b.ph) * 0.3, 39.6 + Math.cos(a) * b.rad); o3.rotation.set(Math.sin(t * 0.7 + b.ph) * 0.3, a + PI / 2, 0.25); o3.scale.setScalar(1); o3.updateMatrix(); bkM.setMatrixAt(i, o3.matrix); }); bkM.instanceMatrix.needsUpdate = true; seal.rotation.z = t * 0.15; seal.material.opacity = 0.7 + Math.sin(t * 1.4) * 0.2;
      gears.forEach(g => { g.rotation.z = t * g.k; }); puffs.forEach(p => { const u = (t * 0.16 + p.ph) % 1; p.position.set(-3.4 + Math.sin(u * 5 + p.ph * 9) * 0.5 * u, 11.5 + u * 4.2, -1.6 - u * 1.2); p.scale.setScalar((0.55 + u * 0.9) * Math.min(1, (1 - u) * 3) + 0.001); }); WS.cr.rotation.y = t * 0.9; WS.cr.position.y = 1.75 + Math.sin(t * 1.5) * 0.08;
      const m = (Date.now() / 60000 + 480) % 720; hall.hands.forEach(h => { h[0].rotation.z = -(m % 60) / 60 * PI * 2; h[1].rotation.z = -m / 720 * PI * 2; }); } };   // 鐘走台灣時間
}
const GEO_S = () => sph(1, 12, 8);
