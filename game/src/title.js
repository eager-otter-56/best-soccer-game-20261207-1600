// The pre-match title card: a broadcast-style match graphic that sits
// over the frozen kick-off frame until the user clicks or presses
// Enter. Like the radar and the broadcast furniture it is a DOM
// overlay on the stage, so the 2D and 3D views share the same card.
// It never appears in shot mode (main.js does not create it there),
// and once dismissed it removes itself from the DOM entirely — there
// is no title state left in the match for anything else to trip over.
//
// The card is also where the game is picked: POCKET, the 7-a-side cup,
// or REAL 11, eleven a side on a real-proportioned pitch. The mode is
// a page-level fact (config.js settles it at load from ?mode=), so a
// switch is a reload with the parameter set or cleared — the card
// never tries to rebuild a match mid-flight.
import { CUP_TITLE, FORM_LABEL, PLAYER_NAMES, REAL_MODE, TEAMS } from './config.js';

export function createTitle(stage, onStart) {
  const style = document.createElement('style');
  style.textContent = `
    #title { position:absolute; inset:0; z-index:20; display:flex; align-items:center; justify-content:center;
      background:radial-gradient(ellipse at 50% 38%, rgba(8,16,30,0.55) 0%, rgba(4,8,16,0.88) 78%);
      font-family:Arial, sans-serif; cursor:pointer; transition:opacity 0.35s ease; }
    #title.gone { opacity:0; pointer-events:none; }
    #title .card { text-align:center; color:#fff; padding:34px 64px 30px; }
    #title .kicker { font-weight:900; font-size:14px; letter-spacing:6px; color:#ffd60a; }
    #title .name { margin-top:6px; font-weight:900; font-size:76px; line-height:1.02; letter-spacing:1px;
      text-shadow:0 4px 24px rgba(0,0,0,0.65); }
    #title .name .thin { color:#ffd60a; }
    #title .cup { margin-top:4px; font-weight:900; font-size:25px; letter-spacing:9px; color:#dfe9f7; }
    #title .rule { width:340px; height:3px; margin:20px auto 18px; background:linear-gradient(90deg, ${TEAMS.home.color}, #ffd60a, ${TEAMS.away.color}); border-radius:2px; }
    #title .modes { display:flex; justify-content:center; gap:10px; margin-bottom:18px; }
    #title .modes button { pointer-events:auto; cursor:pointer; padding:9px 22px; border-radius:20px;
      background:rgba(10,20,38,0.82); border:2px solid rgba(255,255,255,0.28); color:#b9cbe4;
      font-family:Arial, sans-serif; font-weight:900; font-size:14.5px; letter-spacing:1.5px; }
    #title .modes button .sub { display:block; margin-top:2px; font-size:10.5px; font-weight:700; letter-spacing:1px; color:#7e93b5; }
    #title .modes button.on { border-color:#ffd60a; color:#ffd60a; background:rgba(60,48,4,0.55); }
    #title .modes button.on .sub { color:#ffe9a8; }
    #title .matchup { display:flex; align-items:stretch; justify-content:center; gap:14px; }
    #title .side { width:238px; padding:12px 10px 11px; border-radius:10px; background:rgba(10,20,38,0.82);
      border:2px solid rgba(255,255,255,0.16); }
    #title .side.h { border-color:${TEAMS.home.color}; }
    #title .side.a { border-color:${TEAMS.away.color}; }
    #title .side .tn { font-weight:900; font-size:21px; letter-spacing:0.5px; }
    #title .side.h .tn { color:#ff8f93; }
    #title .side.a .tn { color:#8fb8ff; }
    #title .side .form { margin-top:3px; font-weight:900; font-size:14px; letter-spacing:3px; color:#ffd60a; }
    #title .side .men { margin-top:6px; font-weight:700; font-size:13.5px; color:#cfe0f5; }
    #title .vs { align-self:center; font-weight:900; font-size:24px; color:#ffd60a; }
    #title .controls { margin-top:18px; font-weight:600; font-size:14.5px; color:#b9cbe4; letter-spacing:0.3px; }
    #title .go { display:inline-block; margin-top:20px; padding:13px 42px; border-radius:28px;
      background:#e53238; border:2px solid rgba(255,255,255,0.55); font-weight:900; font-size:21px;
      letter-spacing:2px; color:#fff; box-shadow:0 6px 22px rgba(0,0,0,0.55); animation:tpulse 1.5s ease-in-out infinite; }
    @keyframes tpulse { 0%,100% { transform:scale(1); } 50% { transform:scale(1.045); } }
  `;
  stage.appendChild(style);
  const el = document.createElement('div');
  el.id = 'title';
  // The three names on each side: the striker, the engine, the keeper
  // — by shirt number, which differs between the two games' shapes.
  const menNums = REAL_MODE ? { home: [9, 7, 1], away: [10, 8, 1] } : { home: [7, 5, 1], away: [7, 5, 1] };
  const men = (team) => menNums[team].map((n) => `No.${n} ${PLAYER_NAMES[team][n]}`).join(' · ');
  const form = (team) => FORM_LABEL[team].split('-').join(' — ');
  el.innerHTML = `
    <div class="card">
      <div class="kicker">TONIGHT · POCKET PITCH STADIUM</div>
      <div class="name">POCKET <span class="thin">PITCH</span></div>
      <div class="cup">${CUP_TITLE}</div>
      <div class="rule"></div>
      <div class="modes">
        <button type="button" data-mode="pocket" class="${REAL_MODE ? '' : 'on'}">POCKET 7v7<span class="sub">3-2-1 · 3 MINUTES</span></button>
        <button type="button" data-mode="real" class="${REAL_MODE ? 'on' : ''}">REAL 11<span class="sub">11v11 · REAL PITCH · 4 MINUTES</span></button>
      </div>
      <div class="matchup">
        <div class="side h"><div class="tn">CRIMSON COMETS</div><div class="form">${form('home')}</div><div class="men">${men('home')}</div></div>
        <div class="vs">VS</div>
        <div class="side a"><div class="tn">AZURE WAVES</div><div class="form">${form('away')}</div><div class="men">${men('away')}</div></div>
      </div>
      <div class="controls">WASD move · J pass · K shoot · hold SPACE for a power shot · SHIFT sprint · L tackle · TAB switch · CLICK pass to a point</div>
      <div class="go">CLICK OR PRESS ENTER — KICK OFF</div>
    </div>`;
  stage.appendChild(el);

  // Mode buttons: a switch is a reload with ?mode= set or cleared
  // (every other parameter, like ?renderer=2d, rides along). They
  // must not fall through to the card's click-to-start.
  for (const btn of el.querySelectorAll('.modes button')) {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const want = btn.dataset.mode;
      if ((want === 'real') === REAL_MODE) return; // already this game
      const q = new URLSearchParams(window.location.search);
      if (want === 'real') q.set('mode', 'real'); else q.delete('mode');
      window.location.search = q.toString();
    });
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    el.classList.add('gone');
    setTimeout(() => { el.remove(); style.remove(); }, 420);
    onStart();
  }
  el.addEventListener('click', start);
  return { start, isStarted: () => started, el };
}
