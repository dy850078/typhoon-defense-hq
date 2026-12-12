// 新世界大廳電視牆的小遊戲：你畫我猜、金曲猜歌王
// 規則跟總部（2D）戰情室的一樣：參加的人、主持棒（搶主持要過半同意）、遊戲紀錄、記分板
// 跟總部不一樣的地方：房間是新世界自己的（兩邊不互通）、答對不送裝備、紀錄裡不放表情符號
// 用法：const GAMES = require('./nw-games.js')(nw, { players, inLobby })；每條連線進來呼叫 GAMES.join(socket, p)，斷線呼叫 GAMES.leave(p)
module.exports = function (nw, o) {
  const players = o.players;
  const DRAW_MAX_STROKES = 4000, GAME_VOTE_MS = 20000, GAME_IDLE_MS = 60000;   // 主持人 60 秒沒動作，別人可以直接接手
  const SONG_GOAL_MAX = 20, SONG_PTS_MAX = 10;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
  const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const len = (s) => [...norm(s)].length;
  const nameOf = (id) => (players.get(id) || {}).name || '';

  function makeGame(key, label, game) {
    const g = Object.assign(game, { key, label, host: null, round: 0, members: new Set(), vote: null, lastHostAct: 0, scores: new Map() });
    g.pub = () => { const v = g.vote;
      return Object.assign({ host: g.host, hostName: nameOf(g.host), round: g.round, playing: g.playing(),
        members: [...g.members].map(id => ({ id, name: nameOf(id) })),
        vote: v && { by: v.by, byName: nameOf(v.by), yes: [...v.yes], need: Math.floor(g.members.size / 2) + 1, ms: v.until - Date.now() },
        scores: [...g.scores].sort((x, y) => y[1] - x[1]).map(([name, pts]) => ({ name, pts })) }, g.extra()); };
    g.state = () => nw.to(key).emit(key + 'State', g.pub());
    g.log = (text, kind) => nw.to(key).emit(key + 'Log', { text, kind: kind || 'sys' });
    g.guessers = () => [...g.members].filter(id => id !== g.host);
    // 換主持人：這一題作廢，重新開始
    g.reset = (host) => { g.host = host; g.vote = null; g.lastHostAct = Date.now(); g.clearRound(); g.state(); };
    g.checkVote = () => { const v = g.vote; if (!v) return;
      v.yes.forEach(id => { if (!g.members.has(id)) v.yes.delete(id); });
      if (!g.members.has(v.by)) { g.vote = null; return g.state(); }
      if (v.yes.size >= Math.floor(g.members.size / 2) + 1) { g.log(`${nameOf(v.by)} 搶到主持棒了，遊戲重新開始`); g.reset(v.by); } else g.state(); };
    g.remove = (id) => { if (!g.members.delete(id)) return;
      if (g.host === id) { g.log(`${nameOf(id)} 放下了主持棒，誰要來當主持人？`); g.reset(null); } else if (g.vote) g.checkVote(); else g.state(); };
    g.addScore = (p, n) => { g.scores.set(p.name, (g.scores.get(p.name) || 0) + n); };   // 記分板用名字記，重新整理也還在
    return g;
  }

  const draw = makeGame('draw', '你畫我猜', {
    answer: '', strokes: [], correct: new Set(),
    playing() { return !!this.answer; },
    extra() { return { len: this.answer ? len(this.answer) : 0, correct: [...this.correct] }; },
    clearRound() { this.answer = ''; this.strokes = []; this.correct.clear(); nw.to('draw').emit('drawClear'); },
    joinData(p) { return { strokes: this.strokes, answer: this.host === p.id ? this.answer : '' }; },
    end(reason) { if (!this.answer) return; this.log(`${reason}答案是「${this.answer}」`, 'answer'); this.answer = ''; this.state(); },
  });
  const song = makeGame('song', '金曲猜歌王', {
    singer: '', title: '', goal: 1, gotSinger: new Set(), gotTitle: new Set(), singerPts: [1], titlePts: [1],
    playing() { return !!this.title; },
    done() { return [...this.gotSinger].filter(id => this.gotTitle.has(id)); },
    extra() { return { singerLen: len(this.singer), titleLen: len(this.title), goal: this.goal, gotSinger: [...this.gotSinger], gotTitle: [...this.gotTitle], done: this.done().length, singerPts: this.singerPts, titlePts: this.titlePts }; },
    clearRound() { this.singer = ''; this.title = ''; this.gotSinger.clear(); this.gotTitle.clear(); },
    joinData(p) { return this.host === p.id ? { singer: this.singer, title: this.title } : {}; },
    end(reason) { if (!this.title) return; this.log(`${reason}答案是「${this.singer}－${this.title}」`, 'answer'); this.singer = ''; this.title = ''; this.state(); },
  });
  // 猜的字跟答案一樣就算對；答案兩個字以上時，猜的字裡有包含答案也算（像「周杰倫 晴天」一次猜兩個）
  const songHit = (guess, ans) => { const a = norm(ans); return !!a && (guess === a || (a.length >= 2 && guess.includes(a))); };
  // 各名次答對的分數，例如 [3, 2, 1]：第 1 個答對 3 分、第 2 個 2 分，之後的人都拿最後一個分數
  const songPts = (v) => { const a = (Array.isArray(v) ? v : []).slice(0, SONG_PTS_MAX).map(n => clamp(Math.round(Number(n)) || 0, 0, 100)); return a.length ? a : [1]; };
  const rankPts = (pts, rank) => pts[Math.min(rank, pts.length - 1)];
  const GAMES = [draw, song];

  function join(socket, p) {
    GAMES.forEach(g => { const k = g.key;
      socket.on(k + 'Join', (ack) => {
        if (typeof ack !== 'function') return;
        if (o.inLobby && !o.inLobby(p)) return ack({ ok: false, error: `要在大廳的電視牆前面才能玩${g.label}` });
        if (!g.members.has(p.id)) { g.members.add(p.id); socket.join(k); g.log(`${p.name} 加入了${g.label}`); }
        ack(Object.assign({ ok: true, state: g.pub() }, g.joinData(p)));
        g.state();
      });
      socket.on(k + 'Leave', () => { socket.leave(k); g.remove(p.id); });
      // 搶主持棒：沒有主持人（或主持人一直沒動）就直接拿到，不然要過半的參與者同意
      socket.on(k + 'Claim', (ack) => {
        if (typeof ack !== 'function' || !g.members.has(p.id)) return;
        if (g.host === p.id) return ack({ ok: false, error: '你已經是主持人了' });
        const now = Date.now();
        if (!g.host || (!g.playing() && now - g.lastHostAct > GAME_IDLE_MS)) { g.log(`${p.name} 拿起了主持棒`); g.reset(p.id); return ack({ ok: true, host: true }); }
        if (g.vote) return ack({ ok: false, error: `${nameOf(g.vote.by)} 正在搶主持棒，先投票吧` });
        const vote = { by: p.id, yes: new Set([p.id]), until: now + GAME_VOTE_MS };
        g.vote = vote; g.log(`${p.name} 想搶主持棒，過半的人同意就換人`);
        setTimeout(() => { if (g.vote !== vote) return; g.vote = null; g.log('投票時間到，主持棒沒有換人'); g.state(); }, GAME_VOTE_MS);
        g.checkVote(); ack({ ok: true });
      });
      socket.on(k + 'Vote', () => { if (!g.members.has(p.id) || !g.vote) return; g.vote.yes.add(p.id); g.checkVote(); });
      socket.on(k + 'Reveal', () => { if (g.members.has(p.id) && g.host === p.id) g.end('主持人公布了，'); });
      socket.on(k + 'ScoreReset', () => { if (!g.members.has(p.id) || g.host !== p.id) return; g.scores.clear(); g.log(`主持人 ${p.name} 清空了記分板，重新計分`); g.state(); });
    });

    // ----- 你畫我猜 -----
    const isHost = () => draw.members.has(p.id) && draw.host === p.id;
    socket.on('drawStart', (answer, ack) => {
      if (typeof ack !== 'function') return;
      if (!isHost()) return ack({ ok: false, error: '只有主持人可以出題' });
      const a = clean(answer, 12);
      if (!norm(a)) return ack({ ok: false, error: '請先輸入答案' });
      // 出題中再送一次就是改題目：不公布舊答案、畫布保留，猜對的人要重猜
      if (draw.answer) {
        if (norm(a) !== norm(draw.answer)) { const had = draw.correct.size; draw.answer = a; draw.correct.clear(); draw.lastHostAct = Date.now();
          draw.log(`主持人改了題目，答案有 ${len(a)} 個字${had ? '，剛剛猜對的要重猜喔' : ''}`); draw.state(); }
        return ack({ ok: true, edited: true });
      }
      draw.answer = a; draw.strokes = []; draw.correct.clear(); draw.round++; draw.lastHostAct = Date.now();
      nw.to('draw').emit('drawClear');
      draw.log(`第 ${draw.round} 題開始，答案有 ${len(a)} 個字`); draw.state();
      ack({ ok: true });
    });
    socket.on('drawStroke', (st) => {
      if (!isHost() || !draw.answer || !st || !Array.isArray(st.pts)) return;   // 主持人出題之後才能畫
      if (draw.strokes.length >= DRAW_MAX_STROKES) return;
      const pts = st.pts.slice(0, 200).map(q => Array.isArray(q) ? [clamp(Math.round(q[0]) || 0, 0, 1000), clamp(Math.round(q[1]) || 0, 0, 1000)] : null).filter(Boolean);
      if (!pts.length) return;
      const s2 = { c: /^#[0-9a-f]{6}$/i.test(st.c) ? st.c : '#2b2a33', w: clamp(Number(st.w) || 6, 1, 60), pts };
      if (['circle', 'rect', 'tri'].includes(st.k)) { if (pts.length !== 2) return; s2.k = st.k; }   // 形狀只帶起點和終點
      if (Number.isSafeInteger(st.id)) s2.id = st.id;   // 同一筆分好幾段送，上一步時整筆一起收回
      draw.strokes.push(s2); draw.lastHostAct = Date.now();
      socket.to('draw').emit('drawStroke', s2);
    });
    socket.on('drawUndo', () => {
      if (!isHost() || !draw.strokes.length) return;
      const id = draw.strokes[draw.strokes.length - 1].id;
      do draw.strokes.pop(); while (id !== undefined && draw.strokes.length && draw.strokes[draw.strokes.length - 1].id === id);
      draw.lastHostAct = Date.now();
      nw.to('draw').emit('drawUndo', id === undefined ? null : id);
    });
    socket.on('drawClear', () => { if (!isHost()) return; draw.strokes = []; nw.to('draw').emit('drawClear'); });
    let lastGuess = 0;
    const guessOk = () => { const now = Date.now(); if (now - lastGuess < 600) return false; lastGuess = now; return true; };
    socket.on('drawGuess', (text, ack) => {
      if (typeof ack !== 'function' || !draw.members.has(p.id)) return;
      if (!guessOk()) return ack({ ok: false });
      const t = clean(text, 20);
      if (!t) return ack({ ok: false });
      if (draw.host === p.id) {   // 主持人可以聊天，但不能把答案講出來
        if (draw.answer && norm(t).includes(norm(draw.answer))) return ack({ ok: false, error: '不能說出答案喔' });
        draw.log(`主持人 ${p.name}：${t}`, 'chat'); return ack({ ok: true });
      }
      if (!draw.answer) { draw.log(`${p.name}：${t}`, 'chat'); return ack({ ok: true }); }
      if (draw.correct.has(p.id)) {   // 猜對的人還是可以聊天，一樣不能說出答案
        if (norm(t).includes(norm(draw.answer))) return ack({ ok: false, error: '不能說出答案喔' });
        draw.log(`${p.name}：${t}`, 'chat'); return ack({ ok: true });
      }
      if (norm(t) !== norm(draw.answer)) { draw.log(`${p.name}：${t}`, 'guess'); return ack({ ok: true, correct: false }); }
      draw.correct.add(p.id); draw.addScore(p, 1);
      draw.log(`${p.name} 猜對了，+1 分`, 'right');
      ack({ ok: true, correct: true });
      if (draw.guessers().every(id => draw.correct.has(id))) draw.end('大家都猜對了，'); else draw.state();
    });

    // ----- 金曲猜歌王：主持人出歌手和歌名，大家分開猜；兩個都猜對的人數到達標人數就結束 -----
    socket.on('songStart', (q, ack) => {
      if (typeof ack !== 'function') return;
      if (!(song.members.has(p.id) && song.host === p.id)) return ack({ ok: false, error: '只有主持人可以出題' });
      const singer = clean(q && q.singer, 20), title = clean(q && q.title, 30);
      if (!norm(singer) || !norm(title)) return ack({ ok: false, error: '歌手和歌名都要填' });
      if (song.title) song.end('換題了，');
      song.singer = singer; song.title = title; song.goal = clamp(Math.round(Number(q.goal)) || 1, 1, SONG_GOAL_MAX);
      song.singerPts = songPts(q.singerPts); song.titlePts = songPts(q.titlePts);
      song.gotSinger.clear(); song.gotTitle.clear(); song.round++; song.lastHostAct = Date.now();
      song.log(`第 ${song.round} 首開始，歌手 ${len(singer)} 個字、歌名 ${len(title)} 個字，${song.goal} 人全部答對就結束`);
      song.state(); ack({ ok: true });
    });
    socket.on('songGuess', (text, ack) => {
      if (typeof ack !== 'function' || !song.members.has(p.id)) return;
      if (!guessOk()) return ack({ ok: false });
      const t = clean(text, 40);
      if (!t) return ack({ ok: false });
      if (song.host === p.id) {
        if (song.title && (songHit(norm(t), song.singer) || songHit(norm(t), song.title))) return ack({ ok: false, error: '不能說出答案喔' });
        song.log(`主持人 ${p.name}：${t}`, 'chat'); return ack({ ok: true });
      }
      if (!song.title) { song.log(`${p.name}：${t}`, 'chat'); return ack({ ok: true }); }
      const hadS = song.gotSinger.has(p.id), hadT = song.gotTitle.has(p.id), g = norm(t);
      // 答對的部分不能再講出來，全部答對之後就是一般聊天
      if ((hadS && songHit(g, song.singer)) || (hadT && songHit(g, song.title))) return ack({ ok: false, error: '不能說出答案喔' });
      if (hadS && hadT) { song.log(`${p.name}：${t}`, 'chat'); return ack({ ok: true }); }
      const hitS = !hadS && songHit(g, song.singer), hitT = !hadT && songHit(g, song.title);
      if (!hitS && !hitT) { song.log(`${p.name}：${t}`, 'guess'); return ack({ ok: true, correct: false }); }
      if (hitS) { const rank = song.gotSinger.size, pts = rankPts(song.singerPts, rank); song.gotSinger.add(p.id); song.addScore(p, pts); song.log(`${p.name} 第 ${rank + 1} 個猜對歌手，+${pts} 分`, 'right'); }
      if (hitT) { const rank = song.gotTitle.size, pts = rankPts(song.titlePts, rank); song.gotTitle.add(p.id); song.addScore(p, pts); song.log(`${p.name} 第 ${rank + 1} 個猜對歌名，+${pts} 分`, 'right'); }
      const both = song.gotSinger.has(p.id) && song.gotTitle.has(p.id);
      if (both) song.log(`${p.name} 歌手和歌名都答對了`, 'both');
      ack({ ok: true, correct: true, singer: hitS, title: hitT, both });
      const done = song.done().length, guessers = song.guessers();
      if (done >= song.goal) song.end(`已經有 ${done} 人全部答對，達標，`);
      else if (guessers.length && guessers.every(id => song.gotSinger.has(id) && song.gotTitle.has(id))) song.end('大家都答對了，');
      else song.state();
    });
  }
  return { join, leave: (p) => { GAMES.forEach(g => g.remove(p.id)); } };
};
