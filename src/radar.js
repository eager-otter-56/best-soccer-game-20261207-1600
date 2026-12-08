// The live radar: a miniature pitch pinned to the bottom-right corner
// of the stage, drawn on its own DOM canvas so both renderers share it.
// Every man is a dot in his team's colour, the ball is a white dot, and
// the player under the user's control wears a yellow ring — the whole
// shape of the game, readable at a glance without leaving the action.
import { MARK, PITCH, TEAMS } from './config.js';

const W = 184, H = 132;
const PAD_X = 8, PAD_TOP = 18, PAD_BOT = 6;
const PW = W - PAD_X * 2; // 168
const PH = H - PAD_TOP - PAD_BOT; // 108

export function createRadar(stage) {
  const el = document.createElement('canvas');
  el.width = W; el.height = H; // attribute size is the display size: index.html scopes its canvas rule to #game
  el.style.cssText = 'position:absolute; right:24px; bottom:44px;' +
    'pointer-events:none; border-radius:3px; z-index:5;' +
    'border:1px solid #d4dae2; box-shadow:0 3px 10px rgba(6,12,24,0.3);';
  stage.appendChild(el);
  const g = el.getContext('2d');

  const mx = (x) => PAD_X + ((x - PITCH.x) / PITCH.w) * PW;
  const my = (y) => PAD_TOP + ((y - PITCH.y) / PITCH.h) * PH;

  function update(state) {
    // Down at full time, with the rest of the broadcast furniture.
    el.style.display = state.phase === 'fulltime' ? 'none' : 'block';
    if (state.phase === 'fulltime') return;
    g.clearRect(0, 0, W, H);
    // Panel and label: the white ground of the design system
    // (theme.js), the pitch drawn on it in a quiet grey-green.
    g.fillStyle = '#f7f8fa';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#7c8aa0';
    g.font = '700 9px Arial, sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('LIVE RADAR', PAD_X, 9);
    // The miniature pitch: boundary, halfway line, centre circle, boxes.
    g.strokeStyle = '#a7b8ad';
    g.lineWidth = 1;
    g.strokeRect(PAD_X, PAD_TOP, PW, PH);
    g.beginPath();
    g.moveTo(PAD_X + PW / 2, PAD_TOP); g.lineTo(PAD_X + PW / 2, PAD_TOP + PH);
    g.stroke();
    g.beginPath(); g.arc(PAD_X + PW / 2, PAD_TOP + PH / 2, 11, 0, Math.PI * 2); g.stroke();
    const boxW = (MARK.boxD / PITCH.w) * PW, boxH = (MARK.boxW / PITCH.h) * PH;
    g.strokeRect(PAD_X, PAD_TOP + PH / 2 - boxH / 2, boxW, boxH);
    g.strokeRect(PAD_X + PW - boxW, PAD_TOP + PH / 2 - boxH / 2, boxW, boxH);
    // The men: team-colour dots, keepers hollow so the last line reads.
    for (const p of state.players) {
      const x = Math.max(PAD_X + 2, Math.min(PAD_X + PW - 2, mx(p.x)));
      const y = Math.max(PAD_TOP + 2, Math.min(PAD_TOP + PH - 2, my(p.y)));
      if (p.controlled) {
        g.strokeStyle = '#101f3c'; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.stroke();
      }
      g.beginPath(); g.arc(x, y, 3.4, 0, Math.PI * 2);
      if (p.role === 'GK') {
        g.strokeStyle = TEAMS[p.team].color; g.lineWidth = 1.6; g.stroke();
      } else {
        g.fillStyle = TEAMS[p.team].color; g.fill();
      }
    }
    // The ball rides on top of everything.
    const bx = Math.max(PAD_X + 2, Math.min(PAD_X + PW - 2, mx(state.ball.x)));
    const by = Math.max(PAD_TOP + 2, Math.min(PAD_TOP + PH - 2, my(state.ball.y)));
    g.beginPath(); g.arc(bx, by, 2.6, 0, Math.PI * 2);
    g.fillStyle = '#ffffff'; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 1; g.stroke();
  }

  return { update, el };
}
