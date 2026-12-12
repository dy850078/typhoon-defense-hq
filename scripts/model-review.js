// 審稿圖：一個指令把一個 3D 模型拍成一整張審稿圖，附上預算和自動檢查報告
//
//   node scripts/model-review.js <模型.glb> [選項]
//     --kind player|npc|prop|boss   用哪一種預算（預設 player）
//     --parts Hair_x,Top_y,Face_z   右邊模型要顯示哪些零件（同一類只會顯示一個）
//     --left char.glb               左邊放什麼來比（預設遊戲現在的人物；--left none 不放）
//     --leftparts Hair_bob,...      左邊人物的零件
//   OUT=資料夾（預設 系統暫存/model-review-<檔名>）
//   QUICK=1                       只拍四個角度、外框、臉（改模型時快速看）
//   BPY_PYTHON=/路徑/python        有裝 bpy（pip install bpy==5.3.0）的 Python；有的話會再跑 Blender 技能包的模型檢查
//
// 做法：開一個暫時的伺服器（資料在暫存資料夾），用無頭瀏覽器打開模型展示間（public/nw-lab.html），
// 用遊戲的畫法（public/nw-style.js）拍：四個角度、跟遊戲人物並排、臉部特寫、遊戲鏡頭（手機大小）、有沒有外框、每個動作的分格。
// 需要 playwright（同 scripts/nw-test.js）。流程說明見 newworld/assets/PIPELINE.md。
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const SRC = args[0];
if (!SRC || !fs.existsSync(SRC)) { console.log('用法：node scripts/model-review.js <模型.glb> [--kind player|npc|prop|boss] [--parts A,B] [--left char.glb]'); process.exit(1); }
const NAME = path.basename(SRC).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/-glb$/, '').replace(/\.glb$/, '') + '.glb';
const KIND = opt('kind', 'player'), LEFT = opt('left', 'char.glb'), PARTS = opt('parts', ''), LPARTS = opt('leftparts', '');
// 預算（手機 60fps 的目標；外框另算一倍的繪製次數）。見 newworld/assets/STYLE.md
const LIMIT = { player: { tris: 20000, draws: 14, mats: 12, bones: 70 }, npc: { tris: 15000, draws: 10, mats: 8, bones: 70 }, prop: { tris: 3000, draws: 3, mats: 4, bones: 4 }, boss: { tris: 30000, draws: 16, mats: 12, bones: 40 } }[KIND];
const OUT = process.env.OUT || path.join(os.tmpdir(), 'model-review-' + NAME.replace('.glb', ''));
const PORT = Number(process.env.NW_TEST_PORT) || 3461, B = 'http://localhost:' + PORT, PW = 'model-review-pw';

async function main() {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUT, { recursive: true });
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'nw-lab-')), data = fs.mkdtempSync(path.join(os.tmpdir(), 'nw-data-'));
  fs.copyFileSync(SRC, path.join(lab, NAME));
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), ADMIN_PASSWORD: PW, DATA_DIR: data, NW_LAB_DIR: lab }, stdio: 'ignore' });
  const stop = () => { try { srv.kill('SIGKILL'); } catch (e) {} for (const d of [lab, data]) try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} };
  process.on('exit', stop);
  for (let i = 0; i < 50; i++) { try { await fetch(B + '/config'); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  const post = async (u, b, h = {}) => (await fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) })).json();
  const ad = await post('/api/admin/login', { password: PW });
  const name = 'review' + (Date.now() % 100000);
  const reg = await post('/api/register', { username: name, password: 'pw123456', email: name + '@example.com', save: { name: '審稿' } });
  await post('/api/admin/role', { username: name, admin: true }, { 'x-admin-token': ad.token });

  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (w, h, dsf = 1) => {
    const pg = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage(); pg.errors = [];
    pg.on('pageerror', e => pg.errors.push(e.message));
    await pg.goto(B + '/'); await pg.evaluate(([t, u]) => { localStorage.setItem('hq-token', t); localStorage.setItem('hq-user', u); }, [reg.token, name]);
    const q = new URLSearchParams({ left: '', right: NAME, ui: '0', t: '0', parts1: PARTS, parts0: LPARTS, ...Object.fromEntries(new URLSearchParams(process.env.LAB_Q || '')) }); // LAB_Q：額外的展示間參數，例如 lc=111111&lw=0.3
    await pg.goto(B + '/nw-lab.html?' + q, { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => window.LAB && window.LAB.ready, null, { timeout: 60000 }).catch(e => { console.log('展示間沒開起來：' + (pg.errors.join(' / ') || e.message)); process.exit(1); });
    await pg.evaluate(() => { document.getElementById('ui').hidden = true; });
    return pg;
  };
  const set = (pg, o) => pg.evaluate((o) => window.LAB.set(o), o);
  const shots = [];
  const shot = async (pg, file, label, group) => { await pg.waitForTimeout(150); const p = path.join(OUT, file + '.png'); await pg.screenshot({ path: p }); shots.push({ p, label, group }); };

  // 1. 四個角度（只有這個模型）
  let pg = await open(600, 860);
  for (const [v, l] of [['front', '正面'], ['q34', '斜前'], ['side', '側面'], ['back', '背面']]) { await set(pg, { view: v }); await shot(pg, '1-' + v, l, '四個角度'); }
  await set(pg, { view: 'q34', line: false }); await shot(pg, '2-noline', '斜前（沒有外框）', '外框比較');
  await set(pg, { view: 'q34', line: true }); await shot(pg, '2-line', '斜前（有外框）', '外框比較');
  await set(pg, { view: 'face' }); await shot(pg, '3-face', '臉部特寫', '外框比較');
  const budget = (await pg.evaluate(() => window.LAB.budget()))[1], clips = (await pg.evaluate(() => window.LAB.clips()))[1];
  // 2. 動作分格（每個動作 5 格，斜前）
  await set(pg, { view: 'q34' });
  if (!process.env.QUICK) for (const [c, dur] of clips.slice(0, 6)) for (let k = 0; k < 5; k++) { await set(pg, { anim: c, t: dur * k / 5 }); await shot(pg, `5-${c}-${k}`, `${c} ${k + 1}/5`, '動作：' + c); }
  const errs = pg.errors.slice();
  // 3. 跟遊戲現在的人物並排
  if (LEFT !== 'none' && !process.env.QUICK) { pg = await open(900, 860); await set(pg, { left: LEFT, anim: 'idle', t: 0 });
    for (const [v, l] of [['front', '正面'], ['q34', '斜前'], ['side', '側面']]) { await set(pg, { view: v }); await shot(pg, '4-pair-' + v, '左：遊戲現在／右：新模型（' + l + '）', '跟遊戲人物並排'); } }
  // 4. 遊戲鏡頭（手機大小，iPhone 13 的畫面比例）
  pg = await open(390, 844, 2); if (LEFT !== 'none') await set(pg, { left: LEFT });
  await set(pg, { view: 'game', anim: 'idle', t: 0 }); await shot(pg, '6-game-phone', '遊戲鏡頭（手機整個畫面）', '遊戲鏡頭');
  await pg.waitForTimeout(100); { const p = path.join(OUT, '6-game-zoom.png'); await pg.screenshot({ path: p, clip: { x: 105, y: 330, width: 180, height: 180 } }); shots.push({ p, label: '手機畫面中間放大（實際大約 1.5 公分寬）', group: '遊戲鏡頭' }); }

  // 5. 自動檢查：預算＋（有 bpy 的話）Blender 技能包的模型檢查
  const lines = [`# ${NAME} 審稿報告`, '', `預算種類：${KIND}`, ''];
  const row = (k, l, v, lim) => { const okk = v <= lim; lines.push(`- ${okk ? '✓' : '✗'} ${l}：${v}（上限 ${lim}）`); return okk; };
  let pass = true;
  pass = row('tris', '面數（看得到的）', budget.tris, LIMIT.tris) && pass;
  pass = row('draws', '繪製次數（不含外框）', budget.draws, LIMIT.draws) && pass;
  pass = row('mats', '材質種類', budget.mats, LIMIT.mats) && pass;
  pass = row('bones', '骨頭', budget.bones, LIMIT.bones) && pass;
  const kb = Math.round(fs.statSync(SRC).size / 1024); lines.push(`- 檔案大小：${kb} KB`, `- 原始高度：${budget.height.toFixed(3)}`, `- 動作：${clips.map(c => c[0] + ' ' + c[1].toFixed(2) + 's').join('、') || '沒有'}`);
  if (errs.length) { pass = false; lines.push('', '## 頁面錯誤', ...errs.map(e => '- ' + e)); }
  if (process.env.BPY_PYTHON) {
    const r = spawnSync(process.env.BPY_PYTHON, [path.join(__dirname, 'model-qa.py'), SRC, PARTS], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const m = (r.stdout || '').match(/QA_JSON (.*)/);
    if (m) { const j = JSON.parse(m[1]); lines.push('', '## Blender 模型檢查（blender-asset-qa）', `結果：${j.pass ? '通過' : '有問題'}`, ...j.errors.map(e => '- ✗ ' + e), ...j.warnings.map(e => '- ⚠ ' + e));
      if (!j.pass) pass = false; }
    else lines.push('', '## Blender 模型檢查', '沒跑成功：' + ((r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' / ')));
  } else lines.push('', '（沒有設定 BPY_PYTHON，略過 Blender 模型檢查）');
  lines.unshift(pass ? '**全部通過**' : '**有沒過的項目**', '');
  fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n') + '\n');

  // 6. 拼成一張審稿圖
  const groups = [...new Set(shots.map(s => s.group))];
  const html = `<body style="margin:0;background:#f6f1dc;font:15px 'Noto Sans TC','WenQuanYi Zen Hei',sans-serif;color:#2b2a33;padding:16px;width:1800px">
    <h2 style="margin:0 0 8px">${NAME}　審稿圖</h2><pre style="font:13px/1.5 inherit;white-space:pre-wrap;margin:0 0 10px">${lines.join('\n').replace(/</g, '&lt;')}</pre>
    ${groups.map(g => `<h3 style="margin:14px 0 6px">${g}</h3><div style="display:flex;flex-wrap:wrap;gap:8px">${shots.filter(s => s.group === g).map(s =>
      `<figure style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(s.p).toString('base64')}" style="height:${/動作/.test(g) ? 300 : 430}px;display:block;border-radius:8px"><figcaption>${s.label}</figcaption></figure>`).join('')}</div>`).join('')}</body>`;
  const sp = await (await browser.newContext({ viewport: { width: 1832, height: 800 } })).newPage();
  await sp.setContent(html); await sp.screenshot({ path: path.join(OUT, '0-review-sheet.png'), fullPage: true });
  await browser.close();
  console.log(lines.join('\n')); console.log('\n審稿圖：' + path.join(OUT, '0-review-sheet.png'));
  stop(); process.exit(pass ? 0 : 2);
}
main().catch(e => { console.error(e); process.exit(1); });
