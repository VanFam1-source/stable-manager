// Race night on the phone: join the TV's room with a horse from this stable, wait in the lobby,
// ride with WHIP and HOLD while the TV shows the race, then take the result home into the
// horse's record. The phone never runs the race; the TV does and sends back a rider's panel.
import { TRACK, CLOTH, TALK, FIELD_SIZE, PARTY } from '../data.js';
import { makeTrack } from '../track.js';
import * as care from '../care.js';
import * as S from '../stable.js';
import { touch } from '../horse.js';
import { cleanRoomCode } from '../party.js';
import { joinRoom } from '../net.js';
import * as sfx from './sfx.js';

const PID_KEY = 'stable-manager.pid';
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const money = (n) => `$${n.toLocaleString('en-US')}`;

// ctx: { app, getStable, save, screen, esc, toast, stableScreen, fillThumbs, record }
export function createTogether(ctx) {
  const { app, save, screen, esc, toast } = ctx;
  const $ = (sel) => app.querySelector(sel);
  // One rider id per browser tab, so a dropped phone can rejoin into its own seat.
  const pid = sessionStorage.getItem(PID_KEY) || (() => { const p = `p${Math.random().toString(36).slice(2, 10)}`; sessionStorage.setItem(PID_KEY, p); return p; })();
  let link = null, code = '', horse = null, lobby = null, view = 'join', started = null, applied = new Set();

  function leave() {
    clearInterval(pinger);
    if (link) { try { link.send({ t: 'leave' }); } catch { /* gone */ } link.close(); }
    link = null; view = 'join';
  }
  // Keep-alive both ways: the TV drops a phone that goes quiet, and the phone notices a TV that does.
  let pinger = null, heard = 0;
  function startPing() {
    clearInterval(pinger); heard = performance.now();
    pinger = setInterval(() => {
      if (!link) { clearInterval(pinger); return; }
      link.send({ t: 'ping' });
      if (performance.now() - heard > PARTY.quietSeconds * 1000 + 1000) { const l = link; link = null; l.close(); onDrop(); }
    }, PARTY.pingSeconds * 1000);
  }

  // ---------- join ----------
  function joinScreen(pre = '', err = '') {
    const st = ctx.getStable();
    view = 'join';
    const ready = st ? S.active(st).filter((h) => care.canRace(h)) : [];
    const tired = st ? S.active(st).filter((h) => !care.canRace(h)) : [];
    screen('Race night', `<div class="rn-hero"><span class="sm-title">RACE NIGHT</span><p class="note">The TV shows the race. Your phone is the reins.</p></div>
      <label class="field">Room code on the TV<input id="room" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(cleanRoomCode(pre))}" placeholder="ABCD" class="rn-code"></label>
      <h3><span class="sm-banner">Pick your horse</span></h3>
      ${ready.map((h) => `<button class="card sm-panel rn-horse" data-id="${h.id}"><span class="pic" data-pic="${h.id}"></span><span class="body"><b>${esc(h.name)}</b>
        <small>${care.runningStyle(h)} · ${ctx.record(h)}</small><small>Rating ${care.rating(h)}</small></span></button>`).join('')
        || '<p class="empty">No horse is fit to race right now.</p>'}
      ${tired.length ? `<p class="note">${tired.map((h) => esc(h.name)).join(', ')} ${tired.length > 1 ? 'are' : 'is'} too tired tonight.</p>` : ''}
      <div id="err" class="err">${esc(err)}</div>
      <p class="note">Race night results count on your horse's record and earnings, and add tiredness like any race. They don't use up today's race.</p>`,
    ctx.stableScreen);
    ctx.fillThumbs('[data-pic]', (el) => S.byId(st, Number(el.dataset.pic)));
    app.querySelectorAll('.rn-horse').forEach((el) => {
      el.onclick = () => {
        sfx.play('tap');
        const c = cleanRoomCode($('#room').value);
        if (c.length < 4) { $('#err').textContent = 'Type the 4-letter room code from the TV first.'; $('#room').focus(); return; }
        connect(c, S.byId(st, Number(el.dataset.id)));
      };
    });
  }

  async function connect(c, h) {
    screen('Race night', `<div class="rn-wait"><span class="sm-title">${esc(c)}</span><p class="note">Finding the TV…</p></div>`, () => { leave(); joinScreen(c); });
    leave();
    code = c; horse = h; lobby = null; view = 'connecting';
    try {
      const me = await joinRoom(c, { data: onMsg, close: onDrop });
      link = me; startPing();
      link.send({ t: 'hello', pid, owner: ctx.getStable().owner, code: S.codeOf(h) });
    } catch (e) { sfx.play('meh'); joinScreen(c, e.message); }
  }
  function onDrop() {
    clearInterval(pinger);
    link = null;
    if (view === 'join') return;
    sfx.play('sad');
    toast('Lost the TV');
    joinScreen(code, 'Lost the connection to the TV. Pick your horse to join again.');
  }

  function onMsg(m) {
    if (!m || typeof m !== 'object') return;
    heard = performance.now();
    if (m.t === 'pong') return;
    if (m.t === 'refused') { const c = code; leave(); sfx.play('meh'); joinScreen(c, m.error); return; }
    if (m.t === 'joined') { sfx.play('ok'); view = 'lobby'; lobbyScreen(); return; }
    if (m.t === 'lobby') { lobby = m; if (view === 'lobby') lobbyScreen(); return; }
    if (m.t === 'wait') { if (view === 'lobby') lobbyScreen(`A race is running on the TV. You're in the next one.`); return; }
    if (m.t === 'start') { started = m; view = 'race'; raceScreen(m); return; }
    if (view === 'race' && race) race.msg(m);
    if (m.t === 'result') { if (race) race.end(); resultScreen(m); }
  }

  // ---------- lobby ----------
  function lobbyScreen(note = '') {
    const meP = lobby && lobby.players.find((p) => p.pid === pid);
    const ready = !!(meP && meP.ready);
    const r = lobby && lobby.race;
    screen(`Room ${esc(code)}`, `
      ${r ? `<div class="sm-panel rn-race"><small>NEXT RACE</small><b>${esc(r.name)}</b><span>${r.distance} m · ${r.surface} · ${money(r.purse)}</span></div>` : ''}
      <div class="rn-me sm-panel"><span class="pic" data-pic="${horse.id}"></span><span class="body"><small>YOU RIDE</small><b>${esc(horse.name)}</b><small>${care.STYLE_HINT[care.runningStyle(horse)] || ''}</small></span></div>
      <button class="sm-btn ${ready ? 'turf' : 'red pulse'} rn-ready" id="ready"><span>${ready ? 'Ready ✓' : 'Tap when ready'}</span></button>
      <div class="rn-players">${lobby ? lobby.players.map((p) => `<div class="rn-p ${p.ready ? 'ok' : ''} ${p.pid === pid ? 'me' : ''}"><b>${esc(p.owner)}</b><span>${esc(p.name)}</span><em>${!p.connected ? 'away' : p.ready ? 'ready' : '...'}</em></div>`).join('') : ''}</div>
      <p class="note center">${esc(note) || 'The race starts when every rider is ready, or when the TV starts it.'}</p>
      <button class="sm-btn ghost" id="leave"><span>Leave race night</span></button>`, () => { leave(); ctx.stableScreen(); });
    ctx.fillThumbs('[data-pic]', () => horse);
    $('#ready').onclick = () => { sfx.play(ready ? 'tap' : 'ok'); link && link.send({ t: 'ready', on: !ready }); };
    $('#leave').onclick = () => { sfx.play('tap'); leave(); ctx.stableScreen(); };
  }

  // ---------- race: the reins ----------
  let race = null;
  function raceScreen(m) {
    app.innerHTML = `<div class="rv rn-reins">
      <div class="rv-top"><div><b>${esc(m.race.name)}</b><small>${m.race.distance} m · ${m.race.surface} · stall ${m.stall + 1}</small></div>
        <div class="rv-pos"><span id="rvPos">-</span><small id="rvGo">${m.race.distance} m</small></div></div>
      <div class="rn-stage" style="--cloth:${m.cloth};--ink:${m.ink}">
        <div class="rn-cloth"><span>${m.stall + 1}</span><small>${esc(horse.name)}</small></div>
        <canvas id="rvMap"></canvas>
        <div id="rvMsg" class="rv-msg">Watch the TV</div>
      </div>
      <div class="rv-panel">
        <div class="rv-bars">
          <label>BREATH<div class="sm-meter"><i id="rvBreath" style="width:100%"></i></div></label>
          <label>WHIP<div class="sm-meter hot"><i id="rvWhip" style="width:100%"></i></div><em id="rvZone">SWEET SPOT</em></label>
        </div>
        <div class="rv-btns"><button id="rvHold" class="sm-btn blue hold"><span>HOLD</span></button><button id="rvWhipBtn" class="sm-btn red whipbtn"><span>WHIP</span></button></div>
      </div></div>`;
    window.scrollTo(0, 0);
    const track = makeTrack({ ...TRACK, raceLength: m.race.distance });
    const map = $('#rvMap'), mctx = map.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => { const w = Math.min(360, app.clientWidth - 28), h = Math.round(w * 0.56); map.width = w * dpr; map.height = h * dpr; map.style.width = `${w}px`; map.style.height = `${h}px`; };
    fit();
    let go = false, last = null, ended = false;
    const msg = $('#rvMsg');
    msg.textContent = 'In the gate';
    const whipBtn = $('#rvWhipBtn'), holdBtn = $('#rvHold');
    const doWhip = (e) => { e.preventDefault(); if (!go || !link) return; link.send({ t: 'whip' }); whipBtn.classList.remove('hit'); void whipBtn.offsetWidth; whipBtn.classList.add('hit'); sfx.play('whip'); };
    const holdOn = (e) => { e.preventDefault(); if (!link) return; link.send({ t: 'hold', on: true }); holdBtn.classList.add('on'); };
    const holdOff = () => { if (!holdBtn.classList.contains('on')) return; link && link.send({ t: 'hold', on: false }); holdBtn.classList.remove('on'); };
    whipBtn.addEventListener('pointerdown', doWhip);
    holdBtn.addEventListener('pointerdown', holdOn);
    holdBtn.addEventListener('pointerup', holdOff); holdBtn.addEventListener('pointerleave', holdOff); holdBtn.addEventListener('pointercancel', holdOff);

    function drawMap(p) {
      const W = map.width / dpr, H = map.height / dpr;
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0); mctx.clearRect(0, 0, W, H);
      const sc = (W - 24) / (track.L + 2 * track.R + 2 * track.width);
      const cx = W / 2, cy = H / 2;
      mctx.lineCap = 'round';
      mctx.strokeStyle = m.race.surface === 'turf' ? '#2fbf55' : '#b07a46'; mctx.lineWidth = Math.max(6, track.width * sc);
      mctx.beginPath();
      for (let s = 0; s <= track.lap; s += 10) { const q = track.place(s, track.width / 2); const x = cx + q.x * sc, y = cy + q.z * sc; s ? mctx.lineTo(x, y) : mctx.moveTo(x, y); }
      mctx.closePath(); mctx.stroke();
      const f0 = track.place(track.finishS, 0), f1 = track.place(track.finishS, track.width);
      mctx.strokeStyle = '#fff'; mctx.lineWidth = 3; mctx.beginPath(); mctx.moveTo(cx + f0.x * sc, cy + f0.z * sc); mctx.lineTo(cx + f1.x * sc, cy + f1.z * sc); mctx.stroke();
      if (!p || !p.map) return;
      p.map.forEach(([s, d], i) => {
        if (i === m.stall) return;
        const q = track.place(s, d); mctx.fillStyle = CLOTH[i]; mctx.beginPath(); mctx.arc(cx + q.x * sc, cy + q.z * sc, 4, 0, Math.PI * 2); mctx.fill();
      });
      const [s, d] = p.map[m.stall]; const q = track.place(s, d);
      mctx.fillStyle = '#ffc93c'; mctx.strokeStyle = '#000'; mctx.lineWidth = 2;
      mctx.beginPath(); mctx.arc(cx + q.x * sc, cy + q.z * sc, 7.5, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
    }
    drawMap(null);

    race = {
      msg(p) {
        if (ended) return;
        if (p.t === 'go') { go = true; sfx.play('gate'); msg.textContent = "They're off!"; setTimeout(() => { if (!ended && !last?.finished) msg.hidden = true; }, 900); }
        else if (p.t === 'whipped') { sfx.vibrate(p.eff > 0.6 ? 25 : 8); }
        else if (p.t === 'panel') {
          go = true; last = p;
          $('#rvPos').textContent = ord(p.position);
          $('#rvGo').textContent = p.finished ? 'FINISHED' : `${Math.ceil(p.toGo / 10) * 10} m to go`;
          const b = $('#rvBreath'); b.style.width = `${p.breath * 100}%`; b.className = p.breath < 0.15 ? 'low' : '';
          $('#rvWhip').style.width = `${Math.min(1, p.strength) * 100}%`;
          $('#rvZone').style.visibility = p.inZone ? 'visible' : 'hidden';
          sfx.crowd(Math.max(0.25, 1 - p.toGo / 600));
          if (p.finished && !msg.dataset.fin) { msg.dataset.fin = '1'; msg.hidden = false; msg.textContent = `${ord(p.place)}!`; sfx.play(p.place === 1 ? 'fanfare' : 'coin'); }
          drawMap(p);
        }
      },
      end() { ended = true; sfx.crowd(0); race = null; },
    };
  }

  // ---------- result: write it into the horse ----------
  function resultScreen(m) {
    const st = ctx.getStable();
    const h = S.byId(st, m.horseId) || horse;
    view = 'result';
    let rep = null;
    const key = `${code}-${m.race.no}-${m.horseId}`;
    if (!applied.has(key) && h) {
      applied.add(key);
      rep = care.recordRace(h, { place: m.place, field: m.field || FIELD_SIZE, prize: m.prize, whips: m.whips, distance: m.distance, feature: -1 }, S.rngFor(st, `night-${m.race.no}`, h.id));
      if (rep.mustRetire) S.retire(st, h.id);
      touch(h); save();
    }
    const rows = m.table.map((r) => `<div class="res ${r.stall === m.stall ? 'me' : ''}"><span class="p">${r.place}</span>
      <span class="n" style="background:${CLOTH[r.stall]};color:${r.stall === 1 || r.stall === 3 ? '#111' : '#fff'}">${r.stall + 1}</span><span class="nm">${esc(r.name)}${r.rider === 'player' ? ' ★' : ''}</span>
      <span class="tm">${r.place === 1 ? '' : `+${r.gap.toFixed(2)}`}</span></div>`).join('');
    screen(esc(m.race.name), `<div class="big-result ${m.place === 1 ? 'win' : ''}"><span class="sm-title">${m.place === 1 ? 'WINNER!' : ord(m.place).toUpperCase()}</span></div>
      <div class="payout"><div><b>${m.prize ? money(m.prize) : '-'}</b><small>Prize</small></div><div><b>${m.whips}</b><small>Whips</small></div><div><b>${h.career.wins}-${h.career.seconds}-${h.career.thirds}</b><small>Record</small></div></div>
      <div class="sm-panel">${rows}</div>
      <p class="center note">Say something to ${esc(h.name)}:</p>
      <div class="talk">${TALK.options.map((o, i) => `<button class="sm-btn ${['turf', 'blue', 'red', 'ghost'][i]}" data-o="${o}"><span>${o}</span></button>`).join('')}</div>
      <p class="center big" id="said"></p>
      ${h.career.retired ? `<p class="note center">That was ${esc(h.name)}'s last race. Retired to the paddock.</p>` : ''}
      <button class="sm-btn red pulse" id="again"><span>${h.career.retired || !care.canRace(h) ? 'Pick another horse ›' : 'Next race ›'}</span></button>
      <button class="sm-btn ghost" id="leave"><span>Leave race night</span></button>`, () => { leave(); ctx.stableScreen(); });
    app.querySelectorAll('[data-o]').forEach((el) => {
      el.onclick = () => {
        const r = care.talk(h, el.dataset.o, m.place <= 3, S.rngFor(st, `night-talk-${m.race.no}`, h.id));
        touch(h); save();
        sfx.play(r.kind === 'love' || r.kind === 'like' ? 'love' : r.kind === 'meh' ? 'meh' : 'sad');
        $('#said').textContent = r.reaction;
        app.querySelectorAll('[data-o]').forEach((b) => { b.disabled = true; });
      };
    });
    $('#again').onclick = () => {
      sfx.play('tap');
      if (h.career.retired || !care.canRace(h)) { const c = code; leave(); joinScreen(c); return; }
      // Send the updated horse so the TV has its new record and tiredness.
      horse = h; view = 'lobby';
      if (link) link.send({ t: 'hello', pid, owner: st.owner, code: S.codeOf(h) }); else { joinScreen(code); return; }
      lobbyScreen();
    };
    $('#leave').onclick = () => { sfx.play('tap'); leave(); ctx.stableScreen(); };
  }

  return { joinScreen, get link() { return link; }, get view() { return view; } };
}
