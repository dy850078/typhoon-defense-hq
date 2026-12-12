// 新世界的「風格套件」：人物和道具在遊戲裡長什麼樣子（明暗分階、蠟筆顆粒、淡棕色外框、燈光）
// 數值跟 newworld/world/10-base.js、50-standard-character.js 現在用的一樣；規則寫在 newworld/assets/STYLE.md。
// 模型展示間（nw-lab.html）用這一份，所以在展示間看到的就是進遊戲之後的樣子。
// 之後新身體進遊戲時，遊戲也改成讀這一份，兩邊就不會各改各的。
import * as THREE from 'three';

export const STYLE = {
  sky: '#f6f1dc', ground: '#f4e7bf',
  ramp: [150, 215, 255],          // 三階明暗（亮、中、暗）
  line: '#c2a48a', lineW: 0.8,    // 外框顏色和整體粗細倍數（遊戲的 Q.lc、Q.lw）
  partLine: 0.02,                 // 人物零件的外框寬度（模型單位，乘上 lineW）
  flat: /face_|glasses|blush|nose/,                                                   // 不貼蠟筆顆粒
  noLine: /face_|blush|nose|glasses|ear_inner|sole|stubble|stripe|string|button|gold/, // 不畫外框
  ink: 0x2b2a33,
  height: 2.15,                   // 遊戲把標準人物縮放成這個高度
};

function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
export function grainTex(size = 256, n = 5000, a = 0.10) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); const r = rnd(5);
  x.fillStyle = '#fff'; x.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(60,40,30,${a})` : `rgba(255,255,255,${a * 2})`; x.fillRect(r() * size, r() * size, 1 + r() * 5, 1 + r() * 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function rampTex(v = STYLE.ramp) {
  const t = new THREE.DataTexture(new Uint8Array(v), v.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
let GRAIN = null, RAMP = null;

// 燈光：暖色天光＋一盞斜上方的太陽（跟遊戲一樣）
export function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff6e0, 0xd9d39a, 1.9));
  const sun = new THREE.DirectionalLight(0xffe9c4, 1.8); sun.position.set(-6, 11, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -3, near: 1, far: 45 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 1.5; scene.add(sun); return sun;
}

// 外框：同一個網格往外推一點、只畫背面（有骨架的也跟著動）
// 外框往外推的方向：同一個位置的點用同一個（平均）法線。
// AI 生成的模型在貼圖接縫處會把點拆開、法線各指各的，直接用會讓外框裂成一塊一塊
function lineNormals(g) {
  const p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 3);
  if (!n) return new THREE.BufferAttribute(out, 3);
  const key = (i) => Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
  const sum = new Map();
  for (let i = 0; i < p.count; i++) { const k = key(i), a = sum.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); sum.set(k, a); }
  for (let i = 0; i < p.count; i++) { const a = sum.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l; }
  return new THREE.BufferAttribute(out, 3);
}

function addLine(o, w, color) {
  const om = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }); // 外框往後推一點，凹處才不會穿到前面
  om.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 lineNormal;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(lineNormal) * ' + w.toFixed(4) + ';');
  };
  const ol = o.clone(); ol.geometry = o.geometry.clone(); ol.geometry.setAttribute('lineNormal', lineNormals(o.geometry)); ol.material = om; ol.castShadow = false; ol.frustumCulled = false;
  if (o.isSkinnedMesh) ol.bind(o.skeleton, o.bindMatrix);
  o.parent.add(ol); o.userData.line = ol; return ol;
}

// 把 Blender 匯出的模型換成遊戲的畫法。o.line：要不要外框；o.lineColor、o.lineW 可以覆蓋
// 材質名稱的規則見 newworld/assets/MOUNTS.md（face_ 開頭＝平塗不描邊）；有頂點色的網格會把頂點色乘上去
export function styleModel(root, o = {}) {
  GRAIN = GRAIN || grainTex(); RAMP = RAMP || rampTex();
  const lineColor = new THREE.Color(o.lineColor || STYLE.line), lw = (o.lineW ?? STYLE.lineW) * STYLE.partLine;
  const meshes = []; root.traverse(m => { if (m.isMesh) meshes.push(m); });
  const lines = [];
  meshes.forEach(m => {
    const src = Array.isArray(m.material) ? m.material[0] : m.material, nm = src.name || '';
    const vc = !!m.geometry.attributes.color;
    m.material = new THREE.MeshToonMaterial({ color: src.color ? src.color.clone() : new THREE.Color('#fff'), map: src.map || (STYLE.flat.test(nm) ? null : GRAIN), gradientMap: RAMP, vertexColors: vc, transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest });
    m.material.userData = { name: nm };
    if (/face_line/.test(nm)) m.material.color.set(STYLE.ink);
    m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
    if (!STYLE.noLine.test(nm)) lines.push(addLine(m, lw, lineColor));
  });
  meshes.forEach(m => { if (m.userData.line) m.userData.line.userData.src = m; });
  const setLines = (on) => lines.forEach(l => { l.visible = on && l.userData.src.visible; });
  setLines(o.line !== false);
  return { meshes, lines, setLines };
}

// 預算：面數、畫幾次（draw call）、材質數、骨頭數；只算看得到的
export function budget(root) {
  let tris = 0, draws = 0, lineDraws = 0; const mats = new Set(), bones = new Set();
  root.traverse(m => {
    if (m.isBone) bones.add(m.name);
    if (!m.isMesh || !m.visible) return; let p = m.parent, vis = true; while (p) { if (!p.visible) vis = false; p = p.parent; } if (!vis) return;
    const g = m.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    if (m.material && m.material.side === THREE.BackSide) { lineDraws++; return; }
    tris += n; draws++; mats.add(m.material.userData && m.material.userData.name || m.material.uuid);
  });
  return { tris: Math.round(tris), draws, lineDraws, mats: mats.size, bones: bones.size };
}
