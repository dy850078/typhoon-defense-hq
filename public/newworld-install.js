// 新世界的「加到主畫面」：註冊 service worker，在進場的等待畫面和「設定」面板各放一張手繪小紙條
// iPhone 沒有安裝按鈕，只能教「分享 → 加入主畫面」；Android 的 Chrome 給「安裝」按鈕。從這一頁加的圖示點下去直接進新世界
// 已經從主畫面打開、用電腦的人不顯示；按過「不用了」之後等待畫面不再出現，設定裡還是找得到
(function (root) {
  if ('serviceWorker' in navigator) root.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  var OFF = 'hq-a2hs-off', ua = navigator.userAgent, Q = new URLSearchParams(location.search);
  var get = function () { try { return localStorage.getItem(OFF); } catch (e) { return '1'; } }, off = function () { try { localStorage.setItem(OFF, '1'); } catch (e) { /* 存不了就算了 */ } };
  var standalone = (root.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || Q.get('a2hs') === 'ios';   // ?a2hs=ios 是測試用
  var touch = (root.matchMedia && matchMedia('(pointer: coarse)').matches) || Q.has('a2hs');
  var inApp = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);   // LINE、IG、FB 裡面開的網頁加不了，要先換到 Safari
  if (standalone || !touch) return;
  var C = root.HQ_CRAYON;
  if (root.HQ_ICONS && C) root.HQ_ICONS.add({
    'ui-share': function (x, r) { x.beginPath(); x.moveTo(17, 19); x.lineTo(11, 19); x.lineTo(11, 42); x.lineTo(37, 42); x.lineTo(37, 19); x.lineTo(31, 19); x.fillStyle = 'rgba(0,0,0,0)'; C.stroke(x, r, 3, '#2f6fd6');
      C.line(x, 24, 31, 24, 6, r, 3, '#2f6fd6'); x.beginPath(); x.moveTo(16, 13); x.lineTo(24, 5); x.lineTo(32, 13); C.stroke(x, r, 3, '#2f6fd6'); },
    'ui-addhome': function (x, r) { C.rect(x, 9, 9, 30, 30, r, 1); C.stroke(x, r, 3, '#2B2A33'); C.line(x, 24, 16, 24, 32, r, 3); C.line(x, 16, 24, 32, 24, r, 3); },
  });
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  var ic = function (key) { var u = root.HQ_ICONS && root.HQ_ICONS.url(key); if (!u) return document.createTextNode(''); var i = el('img', 'a2hs-ic'); i.src = u; i.alt = ''; return i; };
  var ask = null, boxes = [];
  // where：'gate' 等待畫面（有「不用了」）、'set' 設定面板（一直都在）
  function build(where) {
    var box = el('div', 'a2hs'), logo = el('img', 'a2hs-logo'), body = el('div', 'a2hs-body'), p = el('p'); box.dataset.at = where; logo.src = '/apple-touch-icon.png'; logo.alt = '';
    body.appendChild(el('b', '', '把新世界加到手機主畫面')); body.appendChild(p); box.appendChild(logo); box.appendChild(body);
    if (ios) { if (inApp) { p.append('下次一點就進來。先用 Safari 打開這一頁，再按 ', ic('ui-share'), '分享 → ', ic('ui-addhome'), '加入主畫面。'); }
      else { p.append('下次一點就進來，畫面也比較大。按 Safari 的 ', ic('ui-share'), '分享 → ', ic('ui-addhome'), '加入主畫面。'); }
      body.appendChild(el('small', '', (inApp ? '' : '找不到分享鈕的話，先按右下角的「⋯」。') + '加好之後從圖示打開要再登入一次，角色都還在。')); }
    else { p.textContent = '下次一點就進來，畫面也比較大。'; var b = el('button', 'opt main a2hs-go', '安裝'); b.type = 'button';
      b.onclick = function () { if (!ask) return; ask.prompt(); ask.userChoice.then(function () { ask = null; boxes.forEach(function (x) { x.remove(); }); }); }; body.appendChild(b); }
    if (where === 'gate') { var no = el('button', 'a2hs-x', '不用了'); no.type = 'button'; no.onclick = function () { off(); box.remove(); }; box.appendChild(no); }
    boxes.push(box); return box;
  }
  function show() {
    var gate = document.getElementById('gate'), set = document.getElementById('set-panel');
    if (gate && !gate.hidden && !get() && !gate.querySelector('.a2hs')) gate.appendChild(build('gate'));
    if (set && !set.querySelector('.a2hs')) { var acts = set.querySelector('.acts'); set.insertBefore(build('set'), acts); }
  }
  var ready = function (f) { if (document.readyState === 'loading') root.addEventListener('DOMContentLoaded', f); else f(); };
  if (ios) { ready(show); return; }
  // Android：Chrome 判斷可以安裝時才會給這個事件，沒有的話就不顯示
  root.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; ready(show); });
  root.addEventListener('appinstalled', function () { boxes.forEach(function (x) { x.remove(); }); });
})(this);
