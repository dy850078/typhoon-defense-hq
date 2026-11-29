// 新世界的小樹屋語音：同一間的人可以直接講話，走到哪都聽得到
// 做法跟總部的一樣（每兩個人之間各連一條 WebRTC，伺服器只幫忙轉送連線資訊），但房間是新世界自己的一份，跟總部的不互通
// 這一版只有語音；視訊和分享畫面之後再加
// 用法：NW_TREE.start(NW, sock, panels, { shut() })，回傳 { open(), inTree(), debug() }
//   之後隊伍語音要接進來：伺服器把人放進屋子之後，這邊收到名單就會自己連線；要主動進某一間可以呼叫回傳的 join(id)
(function (root) {
  var LS = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* 存不了就算了 */ } return null; };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(key, cls) { var u = root.HQ_ICONS && root.HQ_ICONS.url(key), i = el('img', cls || 'ic'); i.alt = ''; if (u) i.src = u; return i; }

  root.NW_TREE = { start: function (NW, sock, panels, o) {
    o = o || {};
    var $ = function (id) { return document.getElementById(id); };
    var toast = function (t) { if (panels) panels.toast(t); };
    var trees = [], myTree = null, stream = null, muted = false, actx = null, busy = false;
    var peers = new Map();      // 對方的連線編號 -> { pc, audio, meter, gain }
    var talking = new Set();    // 正在講話的人（只看得到同一間的）
    var marked = new Set();     // 名字旁邊有麥克風記號的人
    var retried = new Set();    // 已經重連過一次的人
    var meTalk = null, meterT = 0, iceList = null, everTalk = false;
    // 音量：整體一條＋每個人一條（0～200%），記在這台裝置上，跟總部用同一組設定
    var master = Number(LS('hq-tree-master') == null ? 100 : LS('hq-tree-master')), vols = {};
    try { vols = JSON.parse(LS('hq-tree-vols') || '{}') || {}; } catch (e) { vols = {}; }
    var volKey = function (m) { return m.user ? '@' + m.user : m.name; };
    var memberOf = function (id) { for (var i = 0; i < trees.length; i++) for (var j = 0; j < trees[i].members.length; j++) if (trees[i].members[j].id === id) return trees[i].members[j]; return null; };
    var nameOf = function (id) { var m = memberOf(id); return m ? m.name : '對方'; };
    var volOf = function (id) { var m = memberOf(id), v = m && vols[volKey(m)]; return v == null ? 100 : v; };
    function applyVol(id) { var pr = peers.get(id); if (pr && pr.gain) pr.gain.gain.value = (master / 100) * (volOf(id) / 100); }
    var mine = function () { for (var i = 0; i < trees.length; i++) if (trees[i].id === myTree) return trees[i]; return null; };
    var isOpen = function () { return !!panels && panels.cur() === 'tree'; };
    var ice = function () { return { iceServers: iceList || [{ urls: 'stun:stun.l.google.com:19302' }] }; };
    var STATE = { connected: ['已接通', 'ok'], failed: ['連不上', 'bad'], closed: ['連不上', 'bad'] };
    var stateOf = function (id) { var pr = peers.get(id); return STATE[pr ? (pr.stuck ? 'failed' : pr.pc.connectionState) : 'new'] || ['連線中…', 'wait']; };
    function showState(id) { var c = document.querySelector('.tr-mem[data-id="' + id + '"] .tr-st'); if (!c) return; var s = stateOf(id); c.textContent = s[0]; c.className = 'tr-st ' + s[1]; }

    // 手機要在「按下去」的當下把聲音打開，不然之後會被擋掉
    function wake() { try { actx = actx || new (root.AudioContext || root.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* 沒有 WebAudio 就退回用 <audio> 播 */ } }
    // 音量計：每 150ms 看一次，超過門檻就算在講話。別人的聲音順便接一個音量旋鈕再送到喇叭，才能調到 200%
    function meter(ms, pr) {
      try {
        wake(); if (!actx) throw new Error('no audio');
        var an = actx.createAnalyser(); an.fftSize = 512;
        var src = actx.createMediaStreamSource(ms); src.connect(an);
        if (pr) { pr.gain = actx.createGain(); src.connect(pr.gain); pr.gain.connect(actx.destination); }
        var buf = new Uint8Array(an.fftSize);
        return function () { an.getByteTimeDomainData(buf); var s = 0; for (var i = 0; i < buf.length; i++) s += (buf[i] - 128) * (buf[i] - 128); return Math.sqrt(s / buf.length); };
      } catch (e) { if (pr) pr.audio.muted = false; return function () { return 0; }; }
    }
    // 名字旁邊的麥克風：有在小樹屋的人都有（靜音是劃掉的麥克風，大家都看得到）；同一間正在講話的人，麥克風外面有一圈一圈的綠色
    function marks() {
      var now = new Set();
      trees.forEach(function (t) { t.members.forEach(function (m) { now.add(m.id); NW.net.mic(m.id, m.id === sock.id, m.muted ? 'btn-mic-off' : 'btn-mic', talking.has(m.id)); }); });
      marked.forEach(function (id) { if (!now.has(id)) NW.net.mic(id, id === sock.id, '', false); });
      marked = now;
    }
    function tick() {
      var now = new Set();
      if (meTalk && !muted && meTalk() > 6) now.add(sock.id);
      peers.forEach(function (pr, id) { if (pr.meter && pr.meter() > 6) now.add(id); });
      var same = now.size === talking.size; if (same) now.forEach(function (id) { if (!talking.has(id)) same = false; });
      if (same) return;
      talking = now; if (now.size) everTalk = true; marks();
      [].forEach.call(document.querySelectorAll('.tr-mem[data-id]'), function (li) { li.classList.toggle('talk', talking.has(li.dataset.id)); });
    }

    function peer(id) {
      if (peers.has(id)) return peers.get(id);
      var pc = new RTCPeerConnection(ice()), pr = { pc: pc, audio: new Audio(), meter: null };
      pr.audio.autoplay = true; pr.audio.playsInline = true; pr.audio.muted = true;   // 聲音走 WebAudio 的音量旋鈕，<audio> 只負責讓瀏覽器收音
      stream.getTracks().forEach(function (tr) { pc.addTrack(tr, stream); });
      pc.onicecandidate = function (e) { if (e.candidate) sock.emit('rtc', { to: id, data: { ice: e.candidate } }); };
      pc.ontrack = function (e) {
        if (e.track.kind !== 'audio') return;
        var ms = e.streams[0] || new MediaStream([e.track]);
        pr.audio.srcObject = ms; var pl = pr.audio.play(); if (pl && pl.catch) pl.catch(function () {});
        pr.meter = meter(ms, pr); applyVol(id);
      };
      var fail = function () {
        if (peers.get(id) !== pr || pr.failed) return;
        pr.failed = true; showState(id);
        if (!retried.has(id)) { retried.add(id);
          if (sock.id < id) setTimeout(function () { if (peers.get(id) === pr && myTree) { drop(id); call(id); } }, 800);
        } else toast('跟 ' + nameOf(id) + ' 的語音連不上，可能是網路環境擋住了');
      };
      pr.watch = setTimeout(function () { if (pc.connectionState !== 'connected') { pr.stuck = true; fail(); } }, 15000);
      pc.onconnectionstatechange = function () {
        if (pc.connectionState === 'connected') { retried.delete(id); clearTimeout(pr.watch); pr.stuck = false; }
        showState(id); if (pc.connectionState === 'failed') fail();
      };
      peers.set(id, pr);
      return pr;
    }
    function drop(id) {
      var pr = peers.get(id); if (!pr) return;
      pr.pc.close(); pr.audio.srcObject = null; clearTimeout(pr.watch);
      if (pr.gain) pr.gain.disconnect();
      peers.delete(id); talking.delete(id);
    }
    function call(id) {
      var pr = peer(id), pc = pr.pc;
      return pc.createOffer().then(function (of) { return pc.setLocalDescription(of); })
        .then(function () { sock.emit('rtc', { to: id, data: { sdp: pc.localDescription } }); })
        .catch(function (e) { console.warn('call', e); });
    }
    sock.on('rtc', function (msg) {
      var from = msg && msg.from, data = msg && msg.data;
      if (!myTree || !stream || !data) return;
      if (!data.sdp && !peers.has(from)) return;
      if (data.sdp && data.sdp.type === 'offer' && peers.has(from) && peers.get(from).pc.remoteDescription) drop(from);   // 對方重新打過來：舊的那條丟掉
      var pr = peer(from), pc = pr.pc;
      pr.chain = (pr.chain || Promise.resolve()).then(function () {
        if (data.sdp) return pc.setRemoteDescription(data.sdp).then(function () {
          if (data.sdp.type !== 'offer') return null;
          return pc.createAnswer().then(function (an) { return pc.setLocalDescription(an); }).then(function () { sock.emit('rtc', { to: from, data: { sdp: pc.localDescription } }); });
        });
        if (data.ice) return pc.addIceCandidate(data.ice);
        return null;
      }).catch(function (e) { console.warn('rtc', e); });
    });
    // 走中繼（Cloudflare）的流量每 30 秒回報一次，伺服器算每個月的上限
    function relayBytes(pr) {
      return pr.pc.getStats().then(function (st) {
        var pair = null;
        st.forEach(function (r) { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
        if (!pair) st.forEach(function (r) { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
        if (!pair) return 0;
        var lc = st.get(pair.localCandidateId), rc = st.get(pair.remoteCandidateId), total = (pair.bytesSent || 0) + (pair.bytesReceived || 0);
        var relay = (lc && lc.candidateType === 'relay') || (rc && rc.candidateType === 'relay'), d = relay ? Math.max(0, total - (pr.relayBytes || 0)) : 0;
        pr.relayBytes = total; return d;
      }).catch(function () { return 0; });
    }
    setInterval(function () {
      if (!myTree || !peers.size) return;
      Promise.all(Array.from(peers.values()).map(relayBytes)).then(function (a) { var n = a.reduce(function (s, v) { return s + v; }, 0); if (n > 0) sock.emit('turnUsage', n); });
    }, 30000);

    var MIC_ERR = { NotAllowedError: '沒有拿到麥克風權限，到瀏覽器的網站設定打開麥克風再試一次', SecurityError: '沒有拿到麥克風權限，到瀏覽器的網站設定打開麥克風再試一次',
      NotFoundError: '找不到麥克風，確認耳機或麥克風有接好', NotReadableError: '麥克風打不開，可能被別的程式占用，或藍牙耳機正在切換，關掉再試一次' };
    function mic() {
      if (stream) return Promise.resolve(true);
      if (!navigator.mediaDevices || !root.RTCPeerConnection) { toast('這個瀏覽器不支援語音通話'); return Promise.resolve(false); }
      toast('正在打開麥克風…');
      var slow = setTimeout(function () { toast('麥克風還沒打開，看一下瀏覽器是不是在問你能不能用麥克風'); }, 6000);
      var get = function (audio) { return navigator.mediaDevices.getUserMedia({ audio: audio }); };
      return get({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }).catch(function (e) {
        if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e;
        return new Promise(function (r) { setTimeout(r, 500); }).then(function () { return get(true); });
      }).then(function (s) {
        clearTimeout(slow); stream = s; muted = false; meTalk = meter(stream);
        clearInterval(meterT); meterT = setInterval(tick, 150); return true;
      }, function (e) { clearTimeout(slow); console.warn('mic', e.name, e.message); toast(MIC_ERR[e.name] || '麥克風打不開（' + e.name + '），再試一次看看'); return false; });
    }
    function hangUp() {
      Array.from(peers.keys()).forEach(drop);
      if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); });
      stream = null; meTalk = null; myTree = null; muted = false;
      clearInterval(meterT); talking = new Set();
      capsule(); marks();
    }
    function enter(res) {
      if (!res || !res.ok) { toast((res && res.error) || '進不去'); if (!myTree) hangUp(); return; }
      Array.from(peers.keys()).forEach(drop);   // 換屋：先跟舊屋的人斷線
      myTree = res.id; if (res.ice) iceList = res.ice;
      retried.clear();
      res.peers.forEach(call);
      capsule(); if (isOpen()) render();   // 名單可能比回應先到，這時面板還不知道你已經在屋裡
    }
    function ask(ev, data) {
      if (busy) return; busy = true; wake();
      mic().then(function (ok) {
        if (!ok) { busy = false; return; }
        sock.timeout(8000).emit(ev, data, function (err, res) { busy = false; enter(err ? { ok: false, error: '伺服器沒回應，等一下再試' } : res); });
      });
    }
    var create = function (name) { ask('treeCreate', { name: name }); }, join = function (id) { ask('treeJoin', id); };
    function leave() { sock.emit('treeLeave'); hangUp(); if (isOpen()) render(); }
    function toggleMute() {
      if (!stream) return;
      muted = !muted; stream.getAudioTracks().forEach(function (tr) { tr.enabled = !muted; });
      sock.emit('treeMute', muted); capsule(); if (isOpen()) render();
    }

    function set(list) {
      trees = list || [];
      var t = mine(), here = function (id) { return t.members.some(function (m) { return m.id === id; }); };
      if (busy) { /* 正在換屋：名單會比伺服器的回應先到，這時還不知道自己搬去哪，等回應來了再說 */ }
      else if (myTree && (!t || !here(sock.id))) { hangUp(); toast('你離開小樹屋了'); }
      else if (t) Array.from(peers.keys()).forEach(function (id) { if (!here(id)) drop(id); else applyVol(id); });
      marks(); capsule();
      var a = document.activeElement;
      if (isOpen() && !(a && a.closest && a.closest('.tr-vol, .tr-new'))) render();   // 正在拉音量或打字就先不重畫
    }
    sock.on('trees', set);
    sock.on('disconnect', function () { if (myTree) { hangUp(); toast('連線斷了，離開小樹屋了'); } });
    var refresh = function () { sock.emit('treeList', function (r) { set(r && r.trees); }); };

    // ---------- 右上的膠囊：在屋裡的時候才有，麥克風開關和離開都在這裡 ----------
    var CAP = $('tree-cap'), BTN = $('b-tree');
    function capsule() {
      if (BTN) BTN.classList.toggle('on', !!myTree);
      if (!CAP) return;
      var t = mine(); CAP.hidden = !myTree; if (!myTree) { CAP.innerHTML = ''; return; }
      CAP.innerHTML = '';
      var nm = el('button', 'tc-name'); nm.type = 'button'; nm.appendChild(icon('btn-tree', 'tc-ic')); nm.appendChild(el('b', '', t ? t.name : '小樹屋')); nm.title = '打開小樹屋'; nm.onclick = open;
      var mc = el('button', 'tc-btn' + (muted ? ' off' : '')); mc.type = 'button'; mc.id = 'tree-mic'; mc.appendChild(icon(muted ? 'btn-mic-off' : 'btn-mic', 'tc-ic'));
      mc.title = muted ? '麥克風關著，點一下打開' : '麥克風開著，點一下靜音'; mc.setAttribute('aria-label', mc.title); mc.setAttribute('aria-pressed', muted ? 'true' : 'false'); mc.onclick = toggleMute;
      var lv = el('button', 'tc-btn tc-leave'); lv.type = 'button'; lv.id = 'tree-leave'; lv.appendChild(icon('act-door', 'tc-ic')); lv.title = '離開小樹屋'; lv.setAttribute('aria-label', lv.title); lv.onclick = leave;
      CAP.appendChild(nm); CAP.appendChild(mc); CAP.appendChild(lv);
    }

    // ---------- 面板：小樹屋的清單、屋裡的人和音量、蓋一間新的 ----------
    function mins(ms) { var m = Math.floor(ms / 60000); return m < 1 ? '剛蓋好' : m < 60 ? '蓋了 ' + m + ' 分鐘' : '蓋了 ' + Math.floor(m / 60) + ' 小時'; }
    function slider(val, onSet, label) {
      var w = el('label', 'jk-vol tr-vol'), r = el('input'), n = el('small', '', val + '%');
      r.type = 'range'; r.min = 0; r.max = 200; r.step = 10; r.value = val; r.setAttribute('aria-label', label);
      r.oninput = function () { n.textContent = r.value + '%'; onSet(Number(r.value)); };
      r.onchange = r.onpointerup = function () { r.blur(); };
      w.appendChild(r); w.appendChild(n); return w;
    }
    function render() {
      if (!panels || !panels.custom) return;
      var keep = isOpen() ? ($('tree-name') || {}).value : '';
      var body = panels.custom('tree', '小樹屋', '同一間的人可以直接講話，走到哪都聽得到。一間最多 8 人。');
      if (myTree) { var mv = el('div', 'tr-master'); mv.appendChild(icon('btn-vol')); mv.appendChild(el('b', '', '語音音量'));
        mv.appendChild(slider(master, function (v) { master = v; LS('hq-tree-master', String(v)); peers.forEach(function (_, id) { applyVol(id); }); }, '整體語音音量')); body.appendChild(mv); }
      if (!trees.length) body.appendChild(el('p', 'tr-empty', '現在還沒有小樹屋，蓋一間邀大家進來聊天吧。'));
      trees.forEach(function (t) {
        var here = t.id === myTree, card = el('div', 'tr-card' + (here ? ' here' : '')), head = el('div', 'tr-head'), inf = el('div', 'tr-inf');
        card.dataset.id = t.id;
        head.appendChild(icon('btn-tree')); inf.appendChild(el('b', '', t.name)); inf.appendChild(el('small', '', '屋主 ' + t.ownerName + '　' + mins(t.ago) + '　' + t.members.length + '/' + t.cap + ' 人')); head.appendChild(inf);
        var full = t.members.length >= t.cap, go = el('button', 'opt' + (here ? '' : ' main'), here ? '離開' : full ? '客滿' : '進去'); go.type = 'button'; go.disabled = !here && full;
        go.onclick = here ? leave : function () { join(t.id); };
        // 麥克風開關：只有圖示的小鈕，跟「離開」排在一起
        if (here) { var sw = el('button', 'tr-sw' + (muted ? ' off' : '')); sw.type = 'button'; sw.id = 'tree-sw'; sw.appendChild(icon(muted ? 'btn-mic-off' : 'btn-mic')); sw.title = muted ? '麥克風關著，點一下打開' : '麥克風開著，點一下靜音'; sw.setAttribute('aria-label', sw.title); sw.setAttribute('aria-pressed', muted ? 'true' : 'false'); sw.onclick = toggleMute; head.appendChild(sw); }
        head.appendChild(go); card.appendChild(head);
        var ul = el('ul', 'tr-mems');
        t.members.forEach(function (m) {
          var me = m.id === sock.id, li = el('li', 'tr-mem' + (talking.has(m.id) ? ' talk' : '') + (me ? ' me' : '')); li.dataset.id = m.id;
          li.appendChild(icon(m.muted ? 'btn-mic-off' : 'btn-mic', 'ic tr-mic'));
          var who = el('div', 'tr-who'), nm = el('b', '', m.name + (me ? '（你）' : '')); who.appendChild(nm);
          if (here && !me) { var s = stateOf(m.id); nm.appendChild(el('span', 'tr-st ' + s[1], s[0])); }
          if (m.user) who.appendChild(el('small', '', '@' + m.user));
          li.appendChild(who);
          if (here && !me) li.appendChild(slider(volOf(m.id), function (v) { vols[volKey(m)] = v; LS('hq-tree-vols', JSON.stringify(vols)); applyVol(m.id); }, m.name + ' 的音量'));
          ul.appendChild(li);
        });
        card.appendChild(ul); body.appendChild(card);
      });
      var f = el('form', 'tr-new'), nmI = el('input'), mk = el('button', 'opt main', myTree ? '蓋一間搬過去' : '蓋一間');
      nmI.id = 'tree-name'; nmI.maxLength = 12; nmI.placeholder = '小樹屋名字（可以不填）'; nmI.autocomplete = 'off'; if (keep) nmI.value = keep; mk.type = 'submit';
      f.appendChild(nmI); f.appendChild(mk); f.onsubmit = function (e) { e.preventDefault(); var v = nmI.value.trim(); nmI.value = ''; nmI.blur(); create(v); };
      body.appendChild(f);
      body.appendChild(el('p', 'sub', '第一次進去，瀏覽器會問你能不能用麥克風。'));
    }
    function open() { if (isOpen()) { panels.close(); return; } if (o.shut) o.shut(); render(); refresh(); }
    if (BTN) BTN.onclick = open;
    capsule();
    return { open: open, join: join, leave: leave, inTree: function () { return !!myTree; },
      // 測試用：看現在的狀態
      debug: function () { var ps = []; peers.forEach(function (pr, id) { ps.push({ id: id, state: pr.pc.connectionState, heard: !!pr.meter }); }); return { tree: myTree, muted: muted, peers: ps, talking: Array.from(talking), everTalk: everTalk, trees: trees }; } };
  } };
})(this);
