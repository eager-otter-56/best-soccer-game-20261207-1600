// Broadcast graphics: the furniture a televised match wears around the
// play — a LIVE pill and the match-momentum strip in the top-right
// corner, and a lower-third ticker that slides in for kick-offs, goals
// and big saves. Like the radar it is a DOM overlay on the stage, so
// both renderers share it, and everything it shows is read from live
// state: the momentum strip plots the possession samples match.js
// files once a second, and the ticker shows the event match.js / ai.js
// last filed. Nothing here is a static picture of excitement.
import { TEAMS } from './config.js';

const MOM_W = 208, MOM_H = 46;

export function createBroadcast(stage) {
  const style = document.createElement('style');
  style.textContent = `
    #bcast { position:absolute; inset:0; pointer-events:none; font-family:Arial, Helvetica, sans-serif; overflow:hidden; z-index:6; }
    #bcast .live { position:absolute; right:24px; top:12px; display:flex; align-items:center; gap:7px;
      padding:5px 12px 5px 10px; background:var(--ui-panel); border-radius:var(--ui-radius);
      border:1px solid var(--ui-line); box-shadow:0 3px 10px rgba(6,12,24,0.3);
      color:var(--ui-ink); font-weight:900; font-size:13px; letter-spacing:2px; }
    #bcast .live .dot { width:9px; height:9px; border-radius:50%; background:#ff2d2d;
      box-shadow:0 0 7px rgba(255,45,45,0.9); }
    #bcast .mom { position:absolute; right:24px; top:46px; background:var(--ui-panel);
      border:1px solid var(--ui-line); border-radius:var(--ui-radius);
      box-shadow:0 3px 10px rgba(6,12,24,0.3); padding:5px 8px 4px; }
    #bcast .mom .lab { display:flex; justify-content:space-between; font-weight:700; font-size:9px;
      letter-spacing:1px; color:var(--ui-ink3); margin-bottom:2px; }
    #bcast .mom .lab .h { color:#e53238; }
    #bcast .mom .lab .a { color:#2b6fe0; }
    #bcast .ticker { position:absolute; left:50%; bottom:92px; transform:translateX(-50%);
      min-width:480px; max-width:720px; display:none; align-items:stretch;
      background:var(--ui-panel); border:1px solid var(--ui-line); border-radius:var(--ui-radius); overflow:hidden;
      box-shadow:0 6px 20px rgba(6,12,24,0.4); }
    #bcast .ticker .bar { width:8px; flex:none; }
    #bcast .ticker .body { padding:8px 18px 9px 14px; }
    #bcast .ticker .title { font-weight:900; font-size:20px; color:var(--ui-ink); letter-spacing:0.4px; white-space:nowrap; }
    #bcast .ticker .sub { margin-top:2px; font-weight:700; font-size:13.5px; color:var(--ui-ink2); white-space:nowrap; }
  `;
  stage.appendChild(style);
  const root = document.createElement('div');
  root.id = 'bcast';
  root.innerHTML = `
    <div class="live"><span class="dot"></span>LIVE</div>
    <div class="mom"><div class="lab"><span class="h">COM</span><span>MATCH MOMENTUM</span><span class="a">WAV</span></div>
      <canvas width="${MOM_W}" height="${MOM_H}"></canvas></div>
    <div class="ticker"><div class="bar"></div><div class="body"><div class="title"></div><div class="sub"></div></div></div>`;
  stage.appendChild(root);
  const liveEl = root.querySelector('.live');
  const momEl = root.querySelector('.mom');
  const dot = root.querySelector('.live .dot');
  const momCanvas = root.querySelector('.mom canvas');
  // The strip canvas paints at its attribute size (208x46): index.html
  // scopes its stage-sized canvas rule to #game alone, so no inline
  // size override is needed here any more.
  momCanvas.style.display = 'block';
  const g = momCanvas.getContext('2d');
  const ticker = root.querySelector('.ticker');
  const tickBar = root.querySelector('.ticker .bar');
  const tickTitle = root.querySelector('.ticker .title');
  const tickSub = root.querySelector('.ticker .sub');
  let lastTickKey = '';
  let tickStart = 0; // when the current ticker's text was filed (state.now)

  function drawMomentum(state) {
    g.clearRect(0, 0, MOM_W, MOM_H);
    const mid = MOM_H / 2;
    // The strip: a centre line, then one bar per sampled second — red
    // reaching up for home pressure, blue reaching down for away, the
    // newest second at the right edge.
    g.fillStyle = '#eceff3';
    g.fillRect(0, 0, MOM_W, mid);
    g.strokeStyle = '#c3ccd8';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, mid + 0.5); g.lineTo(MOM_W, mid + 0.5); g.stroke();
    const samples = state.momentum || [];
    const bw = MOM_W / 56;
    const x0 = MOM_W - samples.length * bw;
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i];
      const h = Math.max(1.5, Math.abs(v) * (mid - 3));
      g.fillStyle = v >= 0 ? TEAMS.home.color : TEAMS.away.color;
      if (v >= 0) g.fillRect(x0 + i * bw + 0.5, mid - h, bw - 1, h);
      else g.fillRect(x0 + i * bw + 0.5, mid, bw - 1, h);
    }
    if (samples.length === 0) {
      g.fillStyle = 'rgba(16,31,60,0.35)';
      g.font = '700 10px Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('—', MOM_W / 2, mid);
    }
  }

  function update(state) {
    // At the whistle the broadcast furniture comes down: a match that
    // has ended is not LIVE, and its momentum strip and radar belong
    // to the game that was, behind the full-time panel.
    const over = state.phase === 'fulltime';
    liveEl.style.display = over ? 'none' : 'flex';
    momEl.style.display = over ? 'none' : 'block';
    // The LIVE dot breathes on the match clock's own beat, so a frozen
    // still (state.now pinned) always catches it lit.
    dot.style.opacity = Math.floor(state.now * 1.3) % 2 === 0 ? '1' : '0.25';
    drawMomentum(state);
    const t = state.ticker;
    if (t && state.now < t.until && state.phase !== 'fulltime') {
      const key = `${t.title}|${t.sub}`;
      if (key !== lastTickKey) {
        lastTickKey = key;
        tickStart = state.now;
        tickTitle.textContent = t.title;
        tickSub.textContent = t.sub;
        tickBar.style.background = t.color || '#ffd60a';
      }
      // Hold, then fade out over the last half second. On the way in
      // the strap slides up into place over a third of a second,
      // fading as it comes — except in a staged still, where the
      // ticker sits already home, exactly as it was posed.
      const remain = t.until - state.now;
      let op = remain < 0.5 ? Math.max(0, remain / 0.5) : 1;
      let slide = 0;
      if (!state.shotMode) {
        const age = state.now - tickStart;
        const sp = Math.min(1, age / 0.3);
        slide = (1 - sp) * (1 - sp) * 30;
        op = Math.min(op, Math.min(1, age / 0.12));
      }
      ticker.style.opacity = String(op);
      ticker.style.transform = `translateX(-50%) translateY(${slide}px)`;
      ticker.style.display = 'flex';
    } else {
      ticker.style.display = 'none';
      lastTickKey = '';
    }
  }

  return { update, el: root };
}
