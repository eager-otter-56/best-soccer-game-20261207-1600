// The pre-match title screen: a football-game menu laid over the
// frozen kick-off frame until the user clicks or presses Enter —
// a slate match bar across the top with both crests, the home
// side's formation diagram on a white panel at the left, and the
// big menu tiles at the right (theme.js owns the language; this
// file only arranges it). It never appears in shot mode (main.js
// does not create it there), and once dismissed it removes itself
// from the DOM entirely — there is no title state left in the
// match for anything else to trip over.
//
// The screen is also where the game is picked: POCKET, the
// 7-a-side cup, or REAL 11, eleven a side on a real-proportioned
// pitch. The mode is a page-level fact (config.js settles it at
// load from ?mode=), so a switch is a reload with the parameter
// set or cleared — the card never tries to rebuild a match
// mid-flight.
import { CUP_TITLE, FORM_LABEL, PLAYER_NAMES, REAL_MODE, TEAMS } from './config.js';
import { crestSVG, formationPanelHTML, injectTheme } from './theme.js';

export function createTitle(stage, onStart) {
  injectTheme(stage);
  const style = document.createElement('style');
  style.textContent = `
    #title { position:absolute; inset:0; z-index:20; cursor:pointer; transition:opacity 0.35s ease;
      background:linear-gradient(180deg, rgba(6,10,18,0.42) 0%, rgba(6,10,18,0.66) 100%);
      font-family:Arial, Helvetica, sans-serif; }
    #title.gone { opacity:0; pointer-events:none; }
    #title .t-main { display:flex; gap:14px; width:1100px; margin:26px auto 0; align-items:flex-start; }
    #title .t-left { width:478px; flex:none; display:flex; flex-direction:column; gap:10px; }
    #title .t-away { display:flex; align-items:center; gap:12px; padding:9px 16px; }
    #title .t-away .an { font-weight:900; font-size:17px; letter-spacing:0.5px; }
    #title .t-away .af { font-weight:700; font-size:12.5px; color:var(--ui-ink3); letter-spacing:1px; }
    #title .t-away .amen { margin-left:auto; font-weight:700; font-size:12px; color:var(--ui-ink2); text-align:right; }
    #title .t-tiles { flex:1; }
    #title .tile-kick { grid-column:1 / -1; padding:20px 22px; animation:tpulse 1.6s ease-in-out infinite; }
    #title .tile-kick .t-lab { font-size:30px; }
    #title .tile-kick .t-sub { font-size:12.5px; }
    #title .tile-how { grid-column:1 / -1; }
    #title .tile-how .how { margin-top:7px; font-weight:600; font-size:13.5px; line-height:1.55; color:var(--ui-ink2); }
    @keyframes tpulse { 0%,100% { transform:scale(1); } 50% { transform:scale(1.018); } }
  `;
  stage.appendChild(style);
  const el = document.createElement('div');
  el.id = 'title';
  // The three names the away strip credits: the striker, the
  // engine, the keeper — by shirt number, which differs between
  // the two games' shapes.
  const menNums = REAL_MODE ? [10, 8, 1] : [7, 5, 1];
  const amen = menNums.map((n) => `No.${n} ${PLAYER_NAMES.away[n]}`).join(' · ');
  el.innerHTML = `
    <div class="ui-topbar">
      ${crestSVG('home', 46)}
      <div class="tb-mid">
        <div class="tb-small">TONIGHT · POCKET PITCH STADIUM · ${CUP_TITLE}</div>
        <div class="tb-big">CRIMSON COMETS <span class="dim">v</span> AZURE WAVES</div>
      </div>
      ${crestSVG('away', 46)}
    </div>
    <div class="t-main">
      <div class="t-left">
        ${formationPanelHTML('home')}
        <div class="ui-panel t-away">
          ${crestSVG('away', 34)}
          <div><div class="an" style="color:${TEAMS.away.color}">AZURE WAVES</div>
          <div class="af">${FORM_LABEL.away} · AWAY</div></div>
          <div class="amen">${amen}</div>
        </div>
      </div>
      <div class="ui-tiles t-tiles">
        <button type="button" class="ui-tile hero tile-kick"><div class="t-lab">Kick Off ▸</div>
          <div class="t-sub">Click or press Enter to play</div></button>
        <button type="button" class="ui-tile ${REAL_MODE ? '' : 'on'}" data-mode="pocket">
          <div class="t-lab">Pocket 7v7</div><div class="t-sub">3-2-1 · 3 minutes · the cup</div></button>
        <button type="button" class="ui-tile ${REAL_MODE ? 'on' : ''}" data-mode="real">
          <div class="t-lab">Real 11</div><div class="t-sub">11v11 · real pitch · 4 minutes</div></button>
        <div class="ui-tile static tile-how"><div class="t-lab" style="font-size:15px">How to play</div>
          <div class="how">WASD move · J pass · K shoot · hold SPACE for a power shot · SHIFT sprint<br>
          L tackle · TAB switch player · CLICK pass to a point · ESC / P pause</div></div>
      </div>
    </div>`;
  stage.appendChild(el);

  // Mode tiles: a switch is a reload with ?mode= set or cleared
  // (every other parameter, like ?renderer=2d, rides along). They
  // must not fall through to the screen's click-to-start.
  for (const btn of el.querySelectorAll('[data-mode]')) {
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
