// The pause menu: Esc or P during play freezes the match and
// opens the football-game pause screen — the same slate match bar
// and formation panel as the title screen (theme.js), with the
// match state in the bar and the way out in big tiles at the
// right: RESUME, RESTART MATCH, the renderer switch and QUIT TO
// TITLE. main.js owns the freeze (it simply stops stepping the
// world while the menu is open, so the clock cannot drift) and
// the actions; this file owns the screen and its open state.
//
// The menu never opens over the title card, at full time or in a
// staged still — main.js only creates it on the live path and only
// honours the toggle keys while a match is running.
import { CUP_LABEL, TEAMS } from './config.js';
import { clockText } from './match.js';
import { crestSVG, formationPanelHTML, injectTheme } from './theme.js';

export function createPause(stage, actions) {
  injectTheme(stage);
  const style = document.createElement('style');
  style.textContent = `
    #pause { position:absolute; inset:0; z-index:30; display:none;
      background:linear-gradient(180deg, rgba(6,10,18,0.42) 0%, rgba(6,10,18,0.66) 100%);
      font-family:Arial, Helvetica, sans-serif; }
    #pause.open { display:block; }
    #pause .p-main { display:flex; gap:14px; width:1100px; margin:26px auto 0; align-items:flex-start; }
    #pause .p-left { width:478px; flex:none; }
    #pause .p-tiles { flex:1; }
    #pause .tile-resume { grid-column:1 / -1; padding:20px 22px; }
    #pause .tile-resume .t-lab { font-size:28px; }
    #pause .tile-quit .t-lab { color:var(--ui-accent); }
  `;
  stage.appendChild(style);
  const el = document.createElement('div');
  el.id = 'pause';
  el.innerHTML = `
    <div class="ui-topbar">
      ${crestSVG('home', 46)}
      <div class="tb-mid">
        <div class="tb-small">${CUP_LABEL} · <span class="p-clock">00:00</span> · PAUSED</div>
        <div class="tb-big"><span class="p-score">COMETS 0 — 0 WAVES</span></div>
      </div>
      ${crestSVG('away', 46)}
    </div>
    <div class="p-main">
      <div class="p-left">${formationPanelHTML('home')}</div>
      <div class="ui-tiles p-tiles">
        <button type="button" class="ui-tile hero tile-resume" data-act="resume">
          <div class="t-lab">Resume ▸</div><div class="t-sub">Back to the match · Esc</div></button>
        <button type="button" class="ui-tile" data-act="restart">
          <div class="t-lab">Restart Match</div><div class="t-sub">Kick off again from 0 — 0</div></button>
        <button type="button" class="ui-tile" data-act="renderer">
          <div class="t-lab">Renderer</div><div class="t-sub p-rend">Now: 3D — tap for 2D</div></button>
        <button type="button" class="ui-tile tile-quit" data-act="quit">
          <div class="t-lab">Quit to Title</div><div class="t-sub">Leave this match</div></button>
        <button type="button" class="ui-tile" data-act="sound">
          <div class="t-lab">Sound</div><div class="t-sub p-snd">On — tap to mute</div></button>
      </div>
    </div>`;
  stage.appendChild(el);
  const scoreEl = el.querySelector('.p-score');
  const clockEl = el.querySelector('.p-clock');
  const rendEl = el.querySelector('.p-rend');
  let open = false;
  let lastKey = '';

  const is2d = () => new URLSearchParams(window.location.search).get('renderer') === '2d';
  rendEl.textContent = is2d() ? 'Now: 2D — tap for 3D' : 'Now: 3D — tap for 2D';

  for (const btn of el.querySelectorAll('[data-act]')) {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'resume') actions.onResume();
      else if (act === 'restart') actions.onRestart();
      else if (act === 'renderer') actions.onRenderer();
      else if (act === 'quit') actions.onQuit();
      else if (act === 'sound') {
        const muted = actions.onSound();
        el.querySelector('.p-snd').textContent = muted ? 'Off — tap for sound' : 'On — tap to mute';
      }
    });
  }

  return {
    el,
    isOpen: () => open,
    open() { open = true; el.classList.add('open'); },
    close() { open = false; el.classList.remove('open'); },
    // The bar over a paused match still tells the score: refresh
    // it from state each frame while open (it cannot change under
    // the freeze, so this settles after one write).
    update(state) {
      if (!open) return;
      const key = `${state.scoreHome}|${state.scoreAway}|${state.time}`;
      if (key === lastKey) return;
      lastKey = key;
      scoreEl.textContent = `${TEAMS.home.name} ${state.scoreHome} — ${state.scoreAway} ${TEAMS.away.name}`;
      clockEl.textContent = clockText(state);
    },
  };
}
