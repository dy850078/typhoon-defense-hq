// ===== 夜間部學院的校區（`makeCampus`，由 `60-play.js` 在長草之前呼叫）=====
// 前院西南邊一整區，紅磚圍牆圍起來：東邊是校門，中間是中庭噴泉，最北邊是大講堂和鐘樓（鏡頭從東南往西北看，所以高的東西放北邊和西邊、正面朝南或朝東）；三個學舍（藥草溫室、契約書庫、鍊金工坊）之後蓋在預留的草地上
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
  { const n = scene.children.length; [[-58, 36, 1.9, '#b9d26c'], [-6, 74, 1.7, '#c4d870'], [-60, 72, 2.0, '#a9c964'], [-6, 97, 1.8, '#b9d26c'], [-56, 99, 1.5, '#f0b25a'], [-44, 73, 1.6, '#c4d870'], [-7, 47, 1.6, '#f0b25a']].forEach(([x, z, s, c]) => { roundTree(x, z, s, c); ROUNDS.push({ x, z, r: 0.3 * s }); }); for (let i = n; i < scene.children.length; i++) { G.add(scene.children[i]); i--; } }
  [[-14, 84], [-10.5, 87], [-15, 89.5]].forEach(([x, z], i) => { const d = grp(x, z, i * 0.9); part(d, new THREE.CylinderGeometry(0.1, 0.13, 1.5, 8), '#a8693f', { pos: [0, 0.75, 0], line: 0.022 }); part(d, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), '#e3c58f', { pos: [0, 1.25, 0], line: 0.025 }); part(d, sph(0.26, 10, 8), '#e3c58f', { pos: [0, 1.95, 0], line: 0.022 }); part(d, new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), '#a8693f', { pos: [0, 1.4, 0], rot: [0, 0, PI / 2], noLine: true }); ROUNDS.push({ x, z, r: 0.4 }); });

  const o3 = new THREE.Object3D();
  return { G, SEATS, CT, GATE: { x: X1, z: GZ }, has: (x, z) => (x > X0 - 0.8 && x < X1 + 0.8 && z > Z0 - 0.8 && z < Z1 + 0.8) || (x > X1 && x < 6.5 && z > 26 && z < GZ + 3),
    tick: (t) => { rings.forEach((g, i) => { g.rotation.y = t * (i % 2 ? -0.5 : 0.35); }); ft.orb.position.y = 3.5 + Math.sin(t * 1.3) * 0.14; lamps.forEach(l => { l.position.y = l.y0 + Math.sin(t * 1.1 + l.ph) * 0.14; });
      glow.forEach((d, i) => { const y = d.y + Math.sin(t * 1.2 + i * 1.7) * 0.13; o3.position.set(d.x, y, d.z); o3.rotation.set(0, 0, 0); o3.scale.setScalar(d.s); o3.updateMatrix(); gl.setMatrixAt(i, o3.matrix); o3.rotation.set(PI / 2, 0, 0); o3.scale.setScalar(1); o3.updateMatrix(); rm.setMatrixAt(i, o3.matrix); }); gl.instanceMatrix.needsUpdate = true; rm.instanceMatrix.needsUpdate = true;
      const m = (Date.now() / 60000 + 480) % 720; hall.hands.forEach(h => { h[0].rotation.z = -(m % 60) / 60 * PI * 2; h[1].rotation.z = -m / 720 * PI * 2; }); } };   // 鐘走台灣時間
}
const GEO_S = () => sph(1, 12, 8);
