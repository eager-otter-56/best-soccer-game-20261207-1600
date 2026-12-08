// Live telemetry: the match's running numbers on a slim strip along
// the bottom of the screen — each side's pass completion, presses won
// and shots, and the ball carrier's remaining stamina. Like the radar
// and the broadcast graphics it is a DOM overlay on the stage, so both
// renderers share it, and every figure is a real count the game keeps
// as it plays: ball.js files each pass attempt and settles it at the
// next trap, ball.js / ai.js count every tackle that wins the ball,
// match.js counts the shots, and the stamina is the carrier's own
// tank (players.js). Nothing on the strip is staged or decorative —
// leave the game running and the numbers move. At the whistle the
// rest of the broadcast furniture comes down, but the strip stays up
// with the final counts: the full-time panel sits above it, so the
// match's totals line the bottom of the screen it ended on.
import { STAMINA_MAX, TEAMS, playerName } from './config.js';
import { controlledPlayer } from './players.js';

export function createTelemetry(stage) {
  const style = document.createElement('style');
  style.textContent = `
    #telemetry { position:absolute; left:50%; bottom:6px; transform:translateX(-50%);
      display:flex; align-items:center; gap:20px; padding:5px 18px 6px;
      background:var(--ui-panel); border:1px solid var(--ui-line); border-radius:var(--ui-radius);
      box-shadow:0 3px 10px rgba(6,12,24,0.3);
      font-family:Arial, Helvetica, sans-serif; font-weight:700; font-size:12.5px; letter-spacing:0.4px;
      color:var(--ui-ink); white-space:nowrap; pointer-events:none; z-index:6; }
    #telemetry .tag { font-weight:900; font-size:10px; letter-spacing:1.5px; color:var(--ui-ink3); }
    #telemetry .h .tn { color:#e53238; }
    #telemetry .a .tn { color:#2b6fe0; }
    #telemetry .mid { color:var(--ui-accent); }
    #telemetry .stam { font-weight:900; }
  `;
  stage.appendChild(style);
  const root = document.createElement('div');
  root.id = 'telemetry';
  root.innerHTML = `
    <span class="tag">MATCH DATA</span>
    <span class="h"></span>
    <span class="mid"></span>
    <span class="a"></span>`;
  stage.appendChild(root);
  const homeEl = root.querySelector('.h');
  const midEl = root.querySelector('.mid');
  const awayEl = root.querySelector('.a');
  let lastKey = '';

  const pct = (ok, att) => (att > 0 ? `${Math.round((ok / att) * 100)}%` : '—');

  function sideText(team, s) {
    const att = team === 'home' ? s.passAttHome : s.passAttAway;
    const ok = team === 'home' ? s.passOkHome : s.passOkAway;
    const tack = team === 'home' ? s.tackHome : s.tackAway;
    const shots = team === 'home' ? s.shotsHome : s.shotsAway;
    return `<span class="tn">${TEAMS[team].short}</span>&nbsp; PASS ${pct(ok, att)} (${ok}/${att})` +
      ` &nbsp;·&nbsp; PRESS ${tack} WON &nbsp;·&nbsp; SHOTS ${shots}`;
  }

  // Whose legs the middle of the strip reports: the man on the ball;
  // while it travels, the man it was played to; during a celebration,
  // the scorer; otherwise the player under the user's hand.
  function carrierOf(state) {
    if (state.ball.owner) return state.ball.owner;
    if (state.phase === 'goal' && state.goalInfo && state.goalInfo.player) return state.goalInfo.player;
    if (state.lastPass && state.ball.lastTouch === state.lastPass.team) return state.lastPass.to;
    return controlledPlayer(state);
  }

  function update(state) {
    root.style.display = 'flex';
    const s = state.stats;
    const over = state.phase === 'fulltime';
    const c = over ? null : carrierOf(state);
    const stam = c ? Math.max(0, Math.round((c.stamina / STAMINA_MAX) * 100)) : null;
    const key = [s.passAttHome, s.passOkHome, s.passAttAway, s.passOkAway,
      s.tackHome, s.tackAway, s.shotsHome, s.shotsAway,
      c ? c.num : '-', stam, over].join('|');
    if (key === lastKey) return;
    lastKey = key;
    homeEl.innerHTML = sideText('home', s);
    awayEl.innerHTML = sideText('away', s);
    if (over) {
      midEl.textContent = 'FULL TIME';
    } else if (c && stam !== null) {
      const col = stam > 50 ? '#2f9e44' : stam >= 25 ? '#d9930d' : '#d92b2b';
      midEl.innerHTML = `No.${c.num} ${playerName(c)} · STAM <span class="stam" style="color:${col}">${stam}%</span>`;
    } else {
      midEl.textContent = '';
    }
  }

  return { update, el: root };
}
