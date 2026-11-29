// 新世界大廳電視牆的小遊戲：你畫我猜、金曲猜歌王（規則跟總部戰情室的一樣，伺服器在 nw-games.js）
// 走到電視牆前面按「小遊戲」打開；房間是新世界自己的，答對不送裝備
// 用法：NW_GAMES.start(NW, sock, panels, { shut() })，回傳 { open(), close(), isOpen() }
// 樣式也寫在這個檔案裡（下面的 CSS），整個遊戲畫面是自己一張大紙，不借用共用面板（要放畫布，共用面板太窄）
(function (root) {
  var CSS = [
    '#nw-games { position: fixed; z-index: 5; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(940px, calc(100vw - 32px)); height: min(660px, calc(100vh - 28px)); box-sizing: border-box; display: flex; flex-direction: column; border: 14px solid transparent; border-image: var(--nw-frame) 28 fill / 14px / 3px stretch; padding: 0 3px 4px; color: var(--note-ink); font-size: 13px; line-height: 1.5; }',
    '#nw-games[hidden] { display: none; }',
    '#nw-games .gm-h { flex: none; display: flex; align-items: center; gap: 6px; margin: 0 -4px 8px; padding: 5px 7px; min-height: 40px; box-sizing: border-box; background: var(--nw-wood) center / 100% 100%; border: 1.5px solid var(--note-ink); border-radius: 9px 6px 10px 7px / 7px 10px 6px 9px; }',
    '#nw-games button { font-family: inherit; color: var(--note-ink); cursor: pointer; }',
    '#nw-games .gm-tab, #nw-games .gm-x, #nw-games .gm-b { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex: none; height: 34px; font: 700 12px/1 \'Noto Sans TC\', \'PingFang TC\', \'Microsoft JhengHei\', sans-serif; color: var(--note-ink); padding: 0 5px; border: 7px solid transparent; border-image: var(--nw-chip) 18 fill / 7px stretch; white-space: nowrap; -webkit-tap-highlight-color: transparent; }',
    '#nw-games .gm-tab img { width: 20px; height: 20px; display: block; } #nw-games .gm-tab.on, #nw-games .gm-b.main, #nw-games .gm-b:hover, #nw-games .gm-tab:hover, #nw-games .gm-x:hover { border-image-source: var(--nw-chip-on); } #nw-games .gm-tab:not(.on) { opacity: .88; }',
    '#nw-games .gm-x { margin-left: auto; width: 34px; padding: 0; } #nw-games .gm-tab:active, #nw-games .gm-b:active, #nw-games .gm-x:active { transform: translate(1px, 2px); }',
    '#nw-games .gm-b.sm { height: 30px; font-weight: 500; font-size: 11.5px; padding: 0 3px; } #nw-games .gm-b:disabled { opacity: .45; cursor: default; }',
    '#nw-games button:focus-visible, #nw-games input:focus-visible { outline: 2px solid var(--note-ink); outline-offset: 1px; }',
    '#nw-games .gm-pan { flex: 1; min-height: 0; display: flex; flex-direction: column; } #nw-games .gm-pan[hidden] { display: none; }',
    '#nw-games .gm-info { flex: none; margin: 0 0 6px; font-weight: 700; }',
    '#nw-games .gm-vote { flex: none; display: flex; align-items: center; gap: 8px; margin: 0 0 6px; padding: 5px 9px; background: #ffe9a8; border: 1.5px dashed rgba(43,42,51,.6); border-radius: 10px 8px 11px 7px; } #nw-games .gm-vote[hidden] { display: none; }',
    '#nw-games .gm-main { flex: 1; min-height: 0; display: flex; gap: 10px; }',
    '#nw-games .gm-board { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; }',
    '#nw-games .gm-side { flex: 0 0 270px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }',
    '#nw-games .gm-stage { flex: 1; min-height: 0; position: relative; display: flex; align-items: center; justify-content: center; }',
    '#nw-games canvas.gm-cv { display: block; max-width: 100%; max-height: 100%; aspect-ratio: 4 / 3; background: #fff; border: 2px solid var(--note-ink); border-radius: 9px 6px 10px 7px; box-sizing: border-box; touch-action: none; }',
    '#nw-games .can-paint canvas.gm-cv { cursor: crosshair; }',
    '#nw-games .gm-tip { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: #fffaf0; border: 2px solid var(--note-ink); border-radius: 12px 9px 13px 8px; padding: 10px 14px; font-weight: 700; text-align: center; white-space: pre-line; box-shadow: 2px 3px 0 rgba(43,42,51,.3); } #nw-games .gm-tip[hidden] { display: none; }',
    '#nw-games .gm-tools, #nw-games .gm-start { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 5px; } #nw-games .gm-pan:not(.is-host) .host-only { display: none; }',
    '#nw-games .gm-sw, #nw-games .gm-tl { all: unset; box-sizing: border-box; cursor: pointer; width: 30px; height: 30px; flex: none; display: grid; place-items: center; border: 1.5px solid rgba(43,42,51,.55); border-radius: 50%; } #nw-games .gm-tl { border-radius: 9px 7px 10px 6px; background: #fff; }',
    '#nw-games .gm-sw.on, #nw-games .gm-tl.on { outline: 2.5px solid var(--note-ink); outline-offset: 1.5px; } #nw-games .gm-sw img, #nw-games .gm-tl img { width: 20px; height: 20px; } #nw-games .gm-tl i { display: block; border-radius: 50%; background: var(--note-ink); }',
    '#nw-games .gm-gap { width: 6px; flex: none; }',
    '#nw-games input { all: unset; box-sizing: border-box; flex: 1; min-width: 0; height: 36px; font: 500 14px/1.2 inherit; font-family: inherit; color: var(--note-ink); background: #fff; border: 1.5px solid rgba(43,42,51,.5); border-radius: 10px 8px 11px 7px; padding: 0 10px; -webkit-user-select: text; user-select: text; } #nw-games input::placeholder { color: rgba(43,42,51,.45); } #nw-games input:disabled { opacity: .5; }',
    '#nw-games .gm-start > input { flex: 1 1 130px; } #nw-games input.sm { flex: 0 0 52px; text-align: center; } #nw-games .gm-start label { display: flex; align-items: center; gap: 4px; font-size: 12px; flex: 0 1 auto; min-width: 0; white-space: nowrap; } #nw-games .gm-start label input:not(.sm) { flex: 0 0 96px; }',
    '#nw-games .gm-mem { flex: none; display: flex; flex-wrap: wrap; gap: 4px; max-height: 58px; overflow: auto; } #nw-games .gm-chip { font-size: 11.5px; padding: 2px 8px; background: #fff; border: 1.5px solid rgba(43,42,51,.4); border-radius: 9px 7px 10px 6px; white-space: nowrap; } #nw-games .gm-chip.me { background: #ffe9a8; } #nw-games .gm-chip.ok { border-color: #3f8a4f; }',
    '#nw-games .gm-sc { flex: none; margin: 0; padding: 4px 8px; list-style: none; background: #fffaf0; border: 1.5px solid rgba(43,42,51,.4); border-radius: 10px 8px 11px 7px; max-height: 92px; overflow: auto; font-size: 12px; }',
    '#nw-games .gm-sc li { display: flex; gap: 6px; } #nw-games .gm-sc li.me { font-weight: 700; } #nw-games .gm-sc .rk { width: 16px; opacity: .7; } #nw-games .gm-sc .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } #nw-games .gm-sc .empty { opacity: .6; } #nw-games .gm-sc-h { flex: none; display: flex; align-items: center; justify-content: space-between; font-weight: 700; font-size: 12px; margin-bottom: -3px; }',
    '#nw-games .gm-log { flex: 1; min-height: 60px; overflow-y: auto; background: #fff; border: 1.5px solid rgba(43,42,51,.4); border-radius: 10px 8px 11px 7px; padding: 5px 8px; font-size: 12.5px; overscroll-behavior: contain; -webkit-user-select: text; user-select: text; touch-action: pan-y; }',
    '#nw-games .gm-log div { overflow-wrap: anywhere; } #nw-games .dl-sys { color: #6d6252; } #nw-games .dl-right, #nw-games .dl-both { color: #2f7a43; font-weight: 700; } #nw-games .dl-answer { color: #b84300; font-weight: 700; } #nw-games .dl-guess { opacity: .85; }',
    '#nw-games .gm-guess { flex: none; display: flex; gap: 5px; } #nw-games .gm-claim { flex: none; display: flex; justify-content: flex-end; }',
    '#nw-games .gm-song { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; background: #fffaf0; border: 2px solid var(--note-ink); border-radius: 12px 9px 13px 8px; padding: 12px; text-align: center; overflow: auto; }',
    '#nw-games .gm-disc { width: 84px; height: 84px; flex: none; border-radius: 50%; background: radial-gradient(circle, #e8604c 0 17%, #2b2a33 18% 100%); border: 2px solid var(--note-ink); } #nw-games .gm-song.playing .gm-disc { animation: jk-spin 3.2s linear infinite; }',
    '#nw-games .gm-slot { min-width: min(280px, 100%); padding: 6px 12px; background: #fff; border: 1.5px solid rgba(43,42,51,.5); border-radius: 10px 8px 11px 7px; } #nw-games .gm-slot small { display: block; opacity: .65; font-size: 11px; } #nw-games .gm-slot b { font-size: 17px; letter-spacing: 1px; overflow-wrap: anywhere; } #nw-games .gm-slot.got { background: #dff0d8; border-color: #3f8a4f; }',
    '#nw-games .gm-note { font-size: 12px; opacity: .8; margin: 0; }',
    '@media (max-width: 820px) { #nw-games .gm-tab { padding: 0 2px; } #nw-games { left: 6px; right: 6px; top: calc(6px + env(safe-area-inset-top)); bottom: calc(6px + env(safe-area-inset-bottom)); width: auto; height: auto; transform: none; } #nw-games .gm-main { flex-direction: column; gap: 6px; overflow-y: auto; -webkit-overflow-scrolling: touch; } #nw-games .gm-board { flex: none; } #nw-games .gm-stage { flex: none; } #nw-games canvas.gm-cv { width: 100%; max-height: 46vh; } #nw-games .gm-side { flex: none; } #nw-games .gm-log { flex: none; height: 110px; } #nw-games .gm-song { flex: none; } #nw-games .gm-disc { width: 56px; height: 56px; } }',
  ].join('\n');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; if (fn) b.onclick = fn; return b; }
  function icon(key) { var u = root.HQ_ICONS && root.HQ_ICONS.url(key), i = el('img'); i.alt = ''; if (u) i.src = u; return i; }

  root.NW_GAMES = { start: function (NW, sock, panels, o) {
    o = o || {};
    var toast = function (t) { if (panels && t) panels.toast(t); };
    var st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    var BOX = el('div'); BOX.id = 'nw-games'; BOX.hidden = true; BOX.setAttribute('role', 'dialog'); BOX.setAttribute('aria-label', '小遊戲'); document.body.appendChild(BOX);
    var head = el('div', 'gm-h'); BOX.appendChild(head);
    var NAMES = { draw: '你畫我猜', song: '金曲猜歌王' }, tabs = {}, G = {}, tab = 'draw', shown = false;
    var meId = function () { return sock.id; };

    // 兩個遊戲共用的部分：說明、投票、參加的人、記分板、紀錄、猜的輸入框、主持棒
    function shell(k) {
      var P = el('section', 'gm-pan'); P.id = k + '-pan'; P.hidden = true;
      var info = el('p', 'gm-info'), vote = el('div', 'gm-vote'), voteT = el('span'), voteY = btn('gm-b sm', '同意', function () { sock.emit(k + 'Vote'); }); vote.hidden = true; vote.appendChild(voteT); vote.appendChild(voteY);
      var main = el('div', 'gm-main'), board = el('div', 'gm-board'), side = el('div', 'gm-side');
      var mem = el('div', 'gm-mem'), scH = el('div', 'gm-sc-h'), sc = el('ol', 'gm-sc'), log = el('div', 'gm-log'), gf = el('form', 'gm-guess'), gi = el('input'), gb = el('button', 'gm-b main', '送出');
      scH.appendChild(el('span', '', '記分板')); scH.appendChild(btn('gm-b sm host-only', '清空', function () { sock.emit(k + 'ScoreReset'); }));
      gi.maxLength = k === 'draw' ? 20 : 40; gi.autocomplete = 'off'; gi.id = k + '-guess'; gb.type = 'submit'; gf.appendChild(gi); gf.appendChild(gb); log.id = k + '-log'; log.setAttribute('role', 'log');
      var claim = btn('gm-b', '當主持人', function () { sock.emit(k + 'Claim', function (r) { if (r && r.error) toast(r.error); }); }); claim.id = k + '-claim';
      side.appendChild(mem); side.appendChild(scH); side.appendChild(sc); side.appendChild(log); var cr = el('div', 'gm-claim'); cr.appendChild(claim); side.appendChild(gf); side.appendChild(cr);
      main.appendChild(board); main.appendChild(side); P.appendChild(info); P.appendChild(vote); P.appendChild(main); BOX.appendChild(P);
      return { P: P, board: board, info: info, guess: gi, gform: gf, log: log,
        addLog: function (l) { var d = el('div', 'dl-' + (l.kind || 'sys'), l.text); log.appendChild(d); while (log.children.length > 80) log.firstChild.remove(); log.scrollTop = log.scrollHeight; },
        // state：伺服器送來的狀態；x：{ info, tag(id), ok(id), placeholder }
        render: function (state, x) {
          var host = state.host === meId(); P.classList.toggle('is-host', host); info.textContent = x.info;
          claim.hidden = host; claim.textContent = state.host ? '搶主持棒' : '當主持人';
          var v = state.vote; vote.hidden = !v; if (v) { voteT.textContent = v.byName + ' 想搶主持棒（' + v.yes.length + ' / ' + v.need + ' 人同意）'; voteY.hidden = v.yes.indexOf(meId()) >= 0; }
          mem.innerHTML = ''; state.members.forEach(function (m) { mem.appendChild(el('span', 'gm-chip' + (m.id === meId() ? ' me' : '') + (x.ok(m.id) ? ' ok' : ''), (m.id === state.host ? '主持・' : x.tag(m.id)) + m.name)); });
          gi.placeholder = host ? (state.playing ? '聊天（不能說出答案喔）' : '聊天') : x.placeholder;
          sc.innerHTML = ''; if (!state.scores.length) sc.appendChild(el('li', 'empty', '還沒有人得分'));
          var my = NW.net.myName ? NW.net.myName() : '', mineI = -1; state.scores.forEach(function (r, i) { if (r.name === my) mineI = i; });
          state.scores.forEach(function (r, i) { if (i >= 5 && i !== mineI) return; var li = el('li', r.name === my ? 'me' : ''); li.appendChild(el('span', 'rk', String(i + 1))); li.appendChild(el('span', 'nm', r.name)); li.appendChild(el('b', '', String(r.pts))); sc.appendChild(li); });
        } };
    }

    // ---------- 你畫我猜 ----------
    G.draw = (function () {
      var S = shell('draw'), stage = el('div', 'gm-stage'), cv = el('canvas', 'gm-cv'), ctx = cv.getContext('2d'); cv.width = 800; cv.height = 600; cv.id = 'draw-cv'; stage.appendChild(cv); S.board.appendChild(stage);
      var COLORS = ['#2b2a33', '#e8384f', '#ff7a2f', '#ffd23f', '#6baf7b', '#4f7cc2', '#7a5cc8', '#a0663e'], SIZES = [4, 10, 22], TOOLS = [['pen', '筆刷'], ['circle', '圓形'], ['rect', '矩形'], ['tri', '三角形']];
      var state = null, answer = '', color = COLORS[0], size = SIZES[1], tool = 'pen', cur = null, sendT = 0, snap = null, strokes = [], sid = Math.floor(Math.random() * 1e6) * 1000;
      var amHost = function () { return !!state && state.host === meId(); };
      function clear() { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); }
      function wipe() { strokes = []; clear(); }
      function paint(s) {
        var k = cv.width / 1000, ky = cv.height / 1000; ctx.save(); ctx.strokeStyle = s.c; ctx.fillStyle = s.c; ctx.lineWidth = s.w * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
        if (s.k && s.k !== 'pen') { var a = s.pts[0], b = s.pts[1], x0 = Math.min(a[0], b[0]) * k, y0 = Math.min(a[1], b[1]) * ky, x1 = Math.max(a[0], b[0]) * k, y1 = Math.max(a[1], b[1]) * ky;
          if (s.k === 'circle') ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, Math.PI * 2); else if (s.k === 'rect') ctx.rect(x0, y0, x1 - x0, y1 - y0); else { ctx.moveTo((x0 + x1) / 2, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.closePath(); }
          ctx.stroke(); ctx.restore(); return; }
        s.pts.forEach(function (q, i) { if (i) ctx.lineTo(q[0] * k, q[1] * ky); else ctx.moveTo(q[0] * k, q[1] * ky); });
        if (s.pts.length === 1) { ctx.arc(s.pts[0][0] * k, s.pts[0][1] * ky, s.w * k / 2, 0, Math.PI * 2); ctx.fill(); } else ctx.stroke(); ctx.restore();
      }
      function add(s) { strokes.push(s); paint(s); }
      function undo(id) { if (!strokes.length) return; do strokes.pop(); while (id != null && strokes.length && strokes[strokes.length - 1].id === id); clear(); strokes.forEach(paint); }
      function askUndo() { if (amHost() && state.playing && !cur) sock.emit('drawUndo'); }
      // 主持人的工具：顏色（最後一個是橡皮擦）、形狀、粗細、上一步、清空
      var tools = el('div', 'gm-tools host-only'), pal = [], tls = [], szs = [];
      COLORS.concat(['#ffffff']).forEach(function (c) { var b = btn('gm-sw' + (c === color ? ' on' : ''), null, function () { color = c; pal.forEach(function (x) { x.classList.toggle('on', x === b); }); }); b.style.background = c; b.title = c === '#ffffff' ? '橡皮擦' : '顏色'; b.setAttribute('aria-label', b.title); if (c === '#ffffff') b.appendChild(icon('tool-eraser')); pal.push(b); tools.appendChild(b); });
      tools.appendChild(el('span', 'gm-gap'));
      TOOLS.forEach(function (t) { var b = btn('gm-tl' + (t[0] === tool ? ' on' : ''), null, function () { tool = t[0]; tls.forEach(function (x) { x.classList.toggle('on', x === b); }); }); b.appendChild(icon('tool-' + t[0])); b.title = t[1]; b.setAttribute('aria-label', t[1]); b.dataset.tool = t[0]; tls.push(b); tools.appendChild(b); });
      tools.appendChild(el('span', 'gm-gap'));
      SIZES.forEach(function (w) { var b = btn('gm-tl' + (w === size ? ' on' : ''), null, function () { size = w; szs.forEach(function (x) { x.classList.toggle('on', x === b); }); }), d = el('i'); d.style.width = d.style.height = Math.max(4, w * 0.8) + 'px'; b.appendChild(d); b.title = '粗細'; b.setAttribute('aria-label', '粗細 ' + w); szs.push(b); tools.appendChild(b); });
      tools.appendChild(el('span', 'gm-gap'));
      tools.appendChild(btn('gm-b sm', '上一步', askUndo)); tools.appendChild(btn('gm-b sm', '清空', function () { if (amHost()) { wipe(); sock.emit('drawClear'); } }));
      S.board.appendChild(tools);
      var sf = el('form', 'gm-start host-only'), ai = el('input'), sb = el('button', 'gm-b main', '出題'); ai.maxLength = 12; ai.placeholder = '輸入答案（別人看不到）'; ai.autocomplete = 'off'; ai.id = 'draw-answer'; sb.type = 'submit'; sb.id = 'draw-start';
      sf.appendChild(ai); sf.appendChild(sb); sf.appendChild(btn('gm-b sm', '公布答案', function () { sock.emit('drawReveal'); })); S.board.appendChild(sf);
      sf.onsubmit = function (e) { e.preventDefault(); var a = ai.value.trim();
        sock.emit('drawStart', a, function (r) { if (!r || !r.ok) { if (r && r.error) toast(r.error); return; } if (r.edited && answer !== a) toast('題目改好了'); answer = a; ai.blur(); render(); }); };
      S.gform.onsubmit = function (e) { e.preventDefault(); var t = S.guess.value.trim(); if (!t) return; S.guess.value = '';
        sock.emit('drawGuess', t, function (r) { if (r && r.error) toast(r.error); if (r && r.correct) toast('猜對了！'); }); };
      function render() {
        if (!state) return; var host = amHost();
        S.P.classList.toggle('can-paint', host && state.playing); sb.textContent = host && state.playing ? '改題目' : '出題';
        if (!state.playing && answer) { answer = ''; ai.value = ''; }
        var has = function (id) { return state.correct.indexOf(id) >= 0; }, gs = state.members.filter(function (m) { return m.id !== state.host; }), right = gs.filter(function (m) { return has(m.id); }).length, info;
        if (!state.host) info = '還沒有主持人，按「當主持人」來出題。';
        else if (!state.playing) info = host ? '你是主持人：先輸入答案、按「出題」，出題後才能開始畫。' : '主持人 ' + state.hostName + ' 正在想題目…';
        else info = host ? '答案「' + answer + '」　已猜對 ' + right + ' / ' + gs.length : state.hostName + ' 出題中　答案有 ' + state.len + ' 個字　已猜對 ' + right + ' / ' + gs.length;
        S.render(state, { info: info, ok: has, tag: function (id) { return has(id) ? '猜對・' : ''; }, placeholder: !state.playing ? '聊天' : has(meId()) ? '猜對了，可以聊天' : '猜猜看（' + state.len + ' 個字）' });
      }
      // 畫布上的提醒（還沒有主持人、還沒出題）
      var tip = el('div', 'gm-tip'), tipT = 0; tip.hidden = true; tip.onclick = function () { tip.hidden = true; }; stage.appendChild(tip);
      function boardTip(t) { tip.textContent = t; tip.hidden = false; clearTimeout(tipT); tipT = setTimeout(function () { tip.hidden = true; }, 2600); }
      function pos(e) { var b = cv.getBoundingClientRect(); return [Math.round((e.clientX - b.left) / b.width * 1000), Math.round((e.clientY - b.top) / b.height * 1000)]; }
      function flush() { sendT = 0; if (!cur || cur.pts.length < 1) return; var s = { c: cur.c, w: cur.w, pts: cur.pts, id: cur.id }; strokes.push(s); sock.emit('drawStroke', s); cur.pts = [cur.pts[cur.pts.length - 1]]; }
      cv.addEventListener('pointerdown', function (e) {
        if (state && !state.host) { e.preventDefault(); boardTip('還沒有主持人喔\n先按「當主持人」才能出題畫畫'); return; }
        if (!amHost()) return; e.preventDefault();
        if (!state.playing) { boardTip('還沒出題喔\n先輸入答案、按「出題」再開始畫'); return; }
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 沒關係 */ }
        if (tool !== 'pen') { snap = ctx.getImageData(0, 0, cv.width, cv.height); cur = { k: tool, c: color, w: size, pts: [pos(e), pos(e)], id: ++sid }; return; }
        cur = { c: color, w: size, pts: [pos(e)], id: ++sid }; paint(cur);
      });
      cv.addEventListener('pointermove', function (e) {
        if (!cur) return;
        if (cur.k) { cur.pts[1] = pos(e); ctx.putImageData(snap, 0, 0); paint(cur); return; }
        var p = pos(e), last = cur.pts[cur.pts.length - 1]; if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 4) return;
        paint({ c: cur.c, w: cur.w, pts: [last, p] }); cur.pts.push(p);
        if (cur.pts.length > 150) flush(); else if (!sendT) sendT = setTimeout(flush, 60);
      });
      function end() {
        if (!cur) return;
        if (cur.k) { var a = cur.pts[0], b = cur.pts[1]; if (Math.abs(a[0] - b[0]) > 6 || Math.abs(a[1] - b[1]) > 6) { strokes.push(cur); sock.emit('drawStroke', cur); } else ctx.putImageData(snap, 0, 0); cur = null; snap = null; return; }
        clearTimeout(sendT); flush(); cur = null;
      }
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && shown && tab === 'draw' && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); askUndo(); } });
      sock.on('drawState', function (s) { if (!state) return; state = s; if (!amHost()) { answer = ''; ai.value = ''; } render(); });
      sock.on('drawLog', function (l) { if (state) S.addLog(l); });
      sock.on('drawStroke', function (s) { if (state) add(s); }); sock.on('drawClear', function () { if (state) wipe(); }); sock.on('drawUndo', function (id) { if (state) undo(id); });
      clear();
      return { P: S.P,
        join: function (done) { sock.emit('drawJoin', function (r) { if (!r || !r.ok) { toast((r && r.error) || '進不去，等一下再試'); return; } S.log.innerHTML = ''; wipe(); r.strokes.forEach(add); answer = r.answer || ''; ai.value = answer; state = r.state; render(); done(); }); },
        leave: function () { if (!state) return; end(); sock.emit('drawLeave'); state = null; },
        debug: function () { return { state: state, strokes: strokes.length, answer: answer }; } };
    })();

    // ---------- 金曲猜歌王 ----------
    G.song = (function () {
      var S = shell('song'), stage = el('div', 'gm-song'), state = null, answer = null;   // answer：主持人自己才知道的 { singer, title }
      var slotS = el('div', 'gm-slot'), slotT = el('div', 'gm-slot'), sB = el('b'), tB = el('b'), goalT = el('p', 'gm-note'), ptsT = el('p', 'gm-note');
      slotS.appendChild(el('small', '', '歌手')); slotS.appendChild(sB); slotT.appendChild(el('small', '', '歌名')); slotT.appendChild(tB); sB.id = 'song-singer-slot'; tB.id = 'song-title-slot';
      stage.appendChild(el('div', 'gm-disc')); stage.appendChild(slotS); stage.appendChild(slotT); stage.appendChild(goalT); stage.appendChild(ptsT); S.board.appendChild(stage);
      var sf = el('form', 'gm-start host-only'), inp = function (id, ph, max, cls) { var i = el('input', cls || ''); i.id = id; i.placeholder = ph; i.maxLength = max; i.autocomplete = 'off'; return i; };
      var iS = inp('song-singer', '歌手', 20), iT = inp('song-title', '歌名', 30), iG = inp('song-goal', '1', 2, 'sm'), iSP = inp('song-singer-pts', '例如 3,2,1', 30), iTP = inp('song-title-pts', '例如 3,2,1', 30), sb = el('button', 'gm-b main', '出題');
      iG.inputMode = 'numeric'; iG.value = '1'; sb.type = 'submit'; sb.id = 'song-start';
      var lab = function (t, i) { var l = el('label'); l.appendChild(el('span', '', t)); l.appendChild(i); return l; };
      sf.appendChild(iS); sf.appendChild(iT); sf.appendChild(lab('幾人全對就結束', iG)); sf.appendChild(lab('歌手分數', iSP)); sf.appendChild(lab('歌名分數', iTP)); sf.appendChild(sb); sf.appendChild(btn('gm-b sm', '公布答案', function () { sock.emit('songReveal'); }));
      S.board.appendChild(sf);
      var amHost = function () { return !!state && state.host === meId(); }, blanks = function (n) { return new Array(n + 1).join('＿'); };
      function render() {
        if (!state) return; var host = amHost(), my = meId(), gotS = state.gotSinger.indexOf(my) >= 0, gotT = state.gotTitle.indexOf(my) >= 0, info;
        if (!state.host) info = '還沒有主持人，按「當主持人」來出題。';
        else if (!state.playing) info = host ? '你是主持人：輸入歌手、歌名和達標人數，按「出題」開始。歌用小樹屋語音唱或放給大家聽。' : '主持人 ' + state.hostName + ' 正在選歌…';
        else info = (host ? '你' : state.hostName) + ' 出題中　全部答對 ' + state.done + ' / ' + state.goal + ' 人就結束';
        stage.classList.toggle('playing', state.playing);
        var slot = function (b, len, got, real) { b.textContent = !state.playing ? '？' : host && real ? real : got ? '答對了' : blanks(len) + '（' + len + ' 個字）'; b.parentNode.classList.toggle('got', state.playing && got); };
        slot(sB, state.singerLen, gotS, answer && answer.singer); slot(tB, state.titleLen, gotT, answer && answer.title);
        var pt = function (a) { return a.map(function (n, i) { return '第 ' + (i + 1) + ' 名 ' + n; }).join('、') + (a.length > 1 ? '，之後 ' + a[a.length - 1] : '') + ' 分'; };
        goalT.textContent = state.playing ? state.done + ' / ' + state.goal + ' 人歌手和歌名都答對' : ''; ptsT.textContent = state.playing ? '歌手：' + pt(state.singerPts) + '　歌名：' + pt(state.titlePts) : '';
        var hs = function (id) { return state.gotSinger.indexOf(id) >= 0; }, ht = function (id) { return state.gotTitle.indexOf(id) >= 0; };
        S.render(state, { info: info, ok: function (id) { return hs(id) && ht(id); }, tag: function (id) { return hs(id) && ht(id) ? '全對・' : hs(id) ? '歌手對・' : ht(id) ? '歌名對・' : ''; },
          placeholder: !state.playing ? '聊天' : gotS && gotT ? '全部答對了，可以聊天' : gotS ? '再猜歌名' : gotT ? '再猜歌手' : '猜歌手或歌名' });
      }
      sf.onsubmit = function (e) { e.preventDefault();
        var pts = function (i) { return i.value.split(/[,，、\s]+/).filter(Boolean).map(Number).filter(function (n) { return isFinite(n) && n >= 0; }); };
        var q = { singer: iS.value.trim(), title: iT.value.trim(), goal: Number(iG.value) || 1, singerPts: pts(iSP), titlePts: pts(iTP) };
        sock.emit('songStart', q, function (r) { if (!r || !r.ok) { if (r && r.error) toast(r.error); return; } answer = { singer: q.singer, title: q.title }; iS.value = ''; iT.value = ''; iT.blur(); iS.blur(); render(); }); };
      S.gform.onsubmit = function (e) { e.preventDefault(); var t = S.guess.value.trim(); if (!t) return; S.guess.value = '';
        sock.emit('songGuess', t, function (r) { if (r && r.error) toast(r.error); if (!r || !r.correct) return;
          toast(r.both ? '歌手和歌名都答對了！' : r.singer ? '歌手答對了，再猜歌名' : '歌名答對了，再猜歌手'); }); };
      sock.on('songState', function (s) { if (!state) return; state = s; if (!amHost() || !s.playing) answer = null; render(); });
      sock.on('songLog', function (l) { if (state) S.addLog(l); });
      return { P: S.P,
        join: function (done) { sock.emit('songJoin', function (r) { if (!r || !r.ok) { toast((r && r.error) || '進不去，等一下再試'); return; } S.log.innerHTML = ''; answer = r.title ? { singer: r.singer, title: r.title } : null; state = r.state; render(); done(); }); },
        leave: function () { if (!state) return; sock.emit('songLeave'); state = null; answer = null; },
        debug: function () { return { state: state, answer: answer }; } };
    })();

    function show(k) { tab = k; Object.keys(G).forEach(function (g) { G[g].P.hidden = g !== k; tabs[g].classList.toggle('on', g === k); tabs[g].setAttribute('aria-pressed', g === k ? 'true' : 'false'); }); }
    Object.keys(NAMES).forEach(function (k) { tabs[k] = btn('gm-tab', NAMES[k], function () { if (k === tab) return; G[tab].leave(); G[k].join(function () { show(k); }); }); tabs[k].dataset.game = k; tabs[k].insertBefore(icon(k === 'draw' ? 'tool-pen' : 'btn-song'), tabs[k].firstChild); head.appendChild(tabs[k]); });
    var X = btn('gm-x', '', close); if (root.NW_X) root.NW_X(X); else X.textContent = '關掉'; head.appendChild(X);
    function open() { if (shown) return; if (o.shut) o.shut(); G[tab].join(function () { show(tab); BOX.hidden = false; shown = true; }); }
    function close() { if (!shown) return; if (BOX.contains(document.activeElement)) document.activeElement.blur(); BOX.hidden = true; shown = false; Object.keys(G).forEach(function (k) { G[k].leave(); }); }
    document.addEventListener('keydown', function (e) { if (shown && e.key === 'Escape') close(); });
    sock.on('disconnect', function () { if (shown) { close(); toast('連線斷了，先離開小遊戲'); } });
    return { open: open, close: close, isOpen: function () { return shown; }, debug: function () { return { tab: tab, draw: G.draw.debug(), song: G.song.debug() }; } };
  } };
})(this);
