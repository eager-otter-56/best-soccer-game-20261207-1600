// Deterministic screenshot scenes: ?shot=1..4 poses a real moment of a real
// match through the game's own state, then the frame is rendered once and
// frozen. Every scene shows the scoreboard and clock large. The cover is an
// action scene — a carrier pressed by an opponent, lining up a pass to a
// sprinting forward — not a kick-off.
import { GOAL_CY, PITCH } from './config.js';
import { setControlled } from './players.js';

function place(state, team, num, x, y, dir) {
  const p = state.players.find((q) => q.team === team && q.num === num);
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.dir = dir === undefined ? (team === 'home' ? 0 : Math.PI) : dir;
  p.stagger = 0;
  return p;
}

function poseKickoff(state, scoreHome, scoreAway, seconds) {
  state.scoreHome = scoreHome; state.scoreAway = scoreAway;
  state.time = seconds;
  state.phase = 'play'; state.phaseT = 0;
  state.stats.shotsHome = 7; state.stats.shotsAway = 5;
  state.stats.possHome = 52; state.stats.possAway = 48;
  state.ball.owner = null; state.ball.trail = [];
  state.ball.targetLine = null; state.ball.targetLineT = 0;
}

export function applyShot(state, id) {
  state.shotMode = id;
  const cx = PITCH.x + PITCH.w / 2, cy = PITCH.y + PITCH.h / 2;
  if (id === '1') {
    // Cover: midfield build-up. The home midfielder carries the ball with
    // a blue presser closing him down (orange chevron overhead), and the
    // pass target line runs to the sprinting forward.
    poseKickoff(state, 1, 1, 105);
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 350, 480);
    place(state, 'home', 3, 640, 250, 0.5);
    place(state, 'home', 4, 560, 560, 0.3);
    const fw = place(state, 'home', 5, 905, 345, -0.25);
    fw.vx = 260; fw.vy = -40; fw.sprinting = true; fw.stamina = 62;
    fw.runPhase = 1.6; // mid-stride, so the sprint reads in his legs too
    place(state, 'away', 1, PITCH.x + PITCH.w - 16, GOAL_CY);
    place(state, 'away', 2, 980, 420, Math.PI);
    const presser = place(state, 'away', 3, 718, 288, -2.69); // the presser, tight on the carrier
    presser.stamina = 40; // yellow bar: the press has cost him
    place(state, 'away', 4, 700, 520, Math.PI);
    place(state, 'away', 5, 480, 380, Math.PI);
    const mf = state.players.find((p) => p.team === 'home' && p.num === 3);
    mf.stamina = 70; // green bar, visibly not full
    state.ball.owner = mf;
    state.ball.x = 685; state.ball.y = 266; // just released, a body-length ahead on the pass line
    state.ball.vx = 452; state.ball.vy = 162; // speed 480 along the line, for the speed lines
    state.ball.trail = [];
    for (let k = 0; k < 5; k++) {
      const d = 16 + k * 7; // trail points on the line, 16-44px out from the carrier
      state.ball.trail.push({ x: 640 + 0.941 * d, y: 250 + 0.337 * d });
    }
    state.ball.targetLine = { x1: 640, y1: 250, x2: 905, y2: 345 };
    state.ball.targetLineT = 10; // keep the pass line visible in the still
    setControlled(state, fw);
  } else if (id === '2') {
    // The shot, just struck: the ball is early in its arc with its shadow
    // already separated, the dotted trail behind it, the predicted arc
    // ahead, and the power gauge still parked over the shooter.
    poseKickoff(state, 1, 1, 131);
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 420, 500);
    place(state, 'home', 3, 700, 260);
    place(state, 'home', 4, 640, 540);
    const fw = place(state, 'home', 5, 845, 415, 0.1);
    fw.stamina = 55;
    place(state, 'away', 1, PITCH.x + PITCH.w - 40, GOAL_CY + 40, Math.PI);
    const gk = state.players.find((p) => p.team === 'away' && p.num === 1);
    gk.vx = 200; gk.vy = 120; // diving at the ball
    gk.runPhase = 2.4; // legs trailing open behind the dive
    place(state, 'away', 2, 1000, 480, Math.PI);
    place(state, 'away', 3, 920, 300, Math.PI);
    place(state, 'away', 4, 760, 560, Math.PI);
    place(state, 'away', 5, 520, 380, Math.PI);
    state.ball.x = 905; state.ball.y = 402; state.ball.z = 30; state.ball.vz = 150;
    state.ball.vx = 640; state.ball.vy = -30;
    state.ball.trail = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      state.ball.trail.push({ x: 868 + t * 37, y: 413 - t * 41 - Math.sin(t * Math.PI) * 6 });
    }
    // The gauge lingers 0.4s after the strike, over the shooter.
    state.shotGaugeT = 0.4; state.shotGaugePower = 0.85;
    state.shotGaugeX = fw.x; state.shotGaugeY = fw.y;
    setControlled(state, fw);
  } else if (id === '3') {
    // The goal: ball in the net, GOAL! banner, crowd jumping, 2-1.
    poseKickoff(state, 2, 1, 154);
    state.phase = 'goal'; state.phaseT = 1.1; state.goalScorer = 'home';
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 480, 480);
    place(state, 'home', 3, 760, 280);
    place(state, 'home', 4, 700, 560);
    const fw = place(state, 'home', 5, 1060, 350, 0.9);
    fw.stamina = 44;
    place(state, 'away', 1, PITCH.x + PITCH.w - 30, GOAL_CY + 70, Math.PI);
    place(state, 'away', 2, 990, 470, Math.PI);
    place(state, 'away', 3, 900, 300, Math.PI);
    place(state, 'away', 4, 780, 540, Math.PI);
    place(state, 'away', 5, 560, 380, Math.PI);
    state.ball.x = PITCH.x + PITCH.w + 14; state.ball.y = GOAL_CY - 12;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
    setControlled(state, fw);
  } else if (id === '4') {
    // Full time: the final score, the stats and the Play Again button.
    state.scoreHome = 2; state.scoreAway = 1;
    state.time = 180;
    state.phase = 'fulltime'; state.phaseT = 0;
    state.stats.shotsHome = 9; state.stats.shotsAway = 6;
    state.stats.possHome = 97; state.stats.possAway = 83;
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 380, 460);
    place(state, 'home', 3, 620, 270);
    place(state, 'home', 4, 600, 540);
    place(state, 'home', 5, 900, 380);
    place(state, 'away', 1, PITCH.x + PITCH.w - 16, GOAL_CY);
    place(state, 'away', 2, 980, 430);
    place(state, 'away', 3, 780, 300);
    place(state, 'away', 4, 720, 540);
    place(state, 'away', 5, 500, 400);
    state.ball.x = cx; state.ball.y = cy;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.owner = null;
    setControlled(state, state.players.find((p) => p.team === 'home' && p.num === 5));
  }
}
