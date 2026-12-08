// Deterministic screenshot scenes: ?shot=1..4 poses a real moment of a real
// match through the game's own state, then the frame is rendered once and
// frozen. Every scene shows the scoreboard and clock large. The four
// stills tell the cup's story: a goalmouth scramble at 02:58 with the
// score level, the tactics that built the team, the goal that broke the
// game open, and the full-time panel with the cup run on it.
import { GOAL_CY, PITCH } from './config.js';
import { setControlled } from './players.js';

function place(state, team, num, x, y, dir, pose) {
  const p = state.players.find((q) => q.team === team && q.num === num);
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.dir = dir === undefined ? (team === 'home' ? 0 : Math.PI) : dir;
  p.stagger = 0;
  p.pose = pose || null; // 'slide' | 'dive' | 'lunge' — read by render3d.js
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
  seedMomentum(state);
  state.ticker = null; // each scene files its own, or none
}

// A lively, deterministic momentum history for the broadcast strip:
// two slow waves beating against each other, the home side finishing
// the stronger — the same curve every run, like everything staged.
function seedMomentum(state) {
  state.momentum = [];
  for (let i = 0; i < 44; i++) {
    const v = Math.sin(i * 0.55) * 0.45 + Math.sin(i * 0.23 + 1.2) * 0.35 + (i / 44 - 0.5) * 0.35;
    state.momentum.push(Math.max(-0.95, Math.min(0.95, v)));
  }
}

export function applyShot(state, id) {
  state.shotMode = id;
  state.runArrow = null;
  const cx = PITCH.x + PITCH.w / 2, cy = PITCH.y + PITCH.h / 2;
  if (id === '1') {
    // Cover: a goalmouth scramble, 2-2 at 02:58. The ball is loose in
    // the six-yard box; the home forward slides in to poke it home, a
    // blue defender lunges across him, and the keeper is already
    // horizontal. Fourteen men now, and the box is properly crowded —
    // midfielders arriving as a second wave behind the front three.
    // The POWER bar rides at 85% over the chaos.
    poseKickoff(state, 2, 2, 178);
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 760, 270);
    place(state, 'home', 3, 880, 590);
    place(state, 'home', 4, 1015, 545, -0.64);
    const mf = place(state, 'home', 5, 1052, 352, 0.3);
    mf.vx = 200; mf.vy = 40; mf.sprinting = true; mf.runPhase = 1.8;
    mf.stamina = 68; // green bar: fresh legs arriving at the scramble
    place(state, 'home', 6, 950, 462, 0.1);
    const fw = place(state, 'home', 7, 1100, 446, -0.5, 'slide');
    fw.runPhase = 1.2;
    fw.stamina = 22; // red bar: he has run himself out getting there
    const gk = place(state, 'away', 1, 1182, 352, 1.9, 'dive');
    gk.runPhase = 2.4; // legs trailing open behind the dive
    gk.stamina = 90;
    place(state, 'away', 2, 1070, 300, 2.6);
    const df = place(state, 'away', 3, 1118, 346, 1.12, 'lunge');
    df.runPhase = 0.8;
    df.stamina = 45; // yellow bar: the chase has cost him
    place(state, 'away', 4, 1024, 268, 2.9);
    place(state, 'away', 5, 1085, 540, 2.8);
    place(state, 'away', 6, 820, 480, Math.PI);
    place(state, 'away', 7, 900, 330, Math.PI);
    state.ball.x = 1154; state.ball.y = 426; state.ball.z = 10;
    state.ball.vx = 140; state.ball.vy = -30; state.ball.vz = 0;
    state.ball.trail = [
      { x: 1096, y: 388 }, { x: 1120, y: 402 }, { x: 1140, y: 412 },
    ];
    state.powerCharge = 0.85;
    setControlled(state, fw);
  } else if (id === '2') {
    // The tactics shot, 0-0 at 00:47, seen from high above: the home
    // side set in its 3-2-1 — three defenders on one line, the double
    // pivot ahead of them, the forward — with the forward's support run
    // arrowed into the space behind the blue back line. The blues hold
    // a compact 3-2-1 block of their own in front of their goal.
    poseKickoff(state, 0, 0, 47);
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 385, 232, 0);
    place(state, 'home', 3, 362, 402, 0);
    place(state, 'home', 4, 385, 572, 0);
    const mf = place(state, 'home', 5, 640, 322, 0.2);
    place(state, 'home', 6, 618, 492, 0.1);
    const fw = place(state, 'home', 7, 872, 312, 0.15);
    fw.vx = 220; fw.vy = -50; fw.sprinting = true; fw.runPhase = 1.4; fw.stamina = 74;
    place(state, 'away', 1, PITCH.x + PITCH.w - 16, GOAL_CY, Math.PI);
    place(state, 'away', 2, 1008, 262, Math.PI);
    place(state, 'away', 3, 988, 402, Math.PI);
    place(state, 'away', 4, 1008, 542, Math.PI);
    place(state, 'away', 5, 878, 348, Math.PI);
    place(state, 'away', 6, 878, 458, Math.PI);
    place(state, 'away', 7, 796, 402, Math.PI);
    state.ball.owner = mf;
    state.ball.x = 672; state.ball.y = 326; state.ball.z = 0;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.trail = [];
    state.runArrow = { pts: [[700, 324], [815, 316], [935, 306], [1022, 296]] };
    setControlled(state, mf);
  } else if (id === '3') {
    // The goal: ball in the net, GOAL! banner, crowd jumping, 3-1.
    // The banner credits the scorer: the forward struck it at 02:52,
    // 104 KM/H off a chance worth xG 0.41, laid on by the pivot — and
    // the lower-third ticker tells the same story underneath.
    poseKickoff(state, 3, 1, 172);
    state.phase = 'goal'; state.phaseT = 1.1; state.goalScorer = 'home';
    state.goalInfo = {
      player: state.players.find((p) => p.team === 'home' && p.num === 7),
      time: 172, speedKmh: 104, xg: 0.41,
      assist: state.players.find((p) => p.team === 'home' && p.num === 5),
    };
    state.ticker = {
      title: 'GOAL — No.7 RYO (COM) · 104 KM/H',
      sub: 'No.7 RYO · 02:52 · 104 KM/H · xG 0.41 · AST No.5 KAI',
      color: '#e53238', until: 1e9, // the frozen frame holds it
    };
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 480, 520);
    place(state, 'home', 3, 700, 240);
    place(state, 'home', 4, 540, 610);
    place(state, 'home', 5, 700, 470);
    place(state, 'home', 6, 830, 290);
    const fw = place(state, 'home', 7, 1060, 350, 0.9);
    fw.stamina = 44;
    place(state, 'away', 1, PITCH.x + PITCH.w - 30, GOAL_CY + 70, Math.PI);
    place(state, 'away', 2, 990, 480, Math.PI);
    place(state, 'away', 3, 900, 290, Math.PI);
    place(state, 'away', 4, 1015, 565, Math.PI);
    place(state, 'away', 5, 780, 545, Math.PI);
    place(state, 'away', 6, 855, 425, Math.PI);
    place(state, 'away', 7, 560, 380, Math.PI);
    state.ball.x = PITCH.x + PITCH.w + 14; state.ball.y = GOAL_CY - 12;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
    setControlled(state, fw);
  } else if (id === '4') {
    // Full time: the final score, the stats, the cup run and Play Again.
    state.scoreHome = 3; state.scoreAway = 2;
    state.time = 180;
    state.phase = 'fulltime'; state.phaseT = 0;
    state.stats.shotsHome = 11; state.stats.shotsAway = 8;
    state.stats.possHome = 104; state.stats.possAway = 96;
    seedMomentum(state);
    place(state, 'home', 1, PITCH.x + 16, GOAL_CY);
    place(state, 'home', 2, 380, 500);
    place(state, 'home', 3, 620, 240);
    place(state, 'home', 4, 520, 615);
    place(state, 'home', 5, 600, 430);
    place(state, 'home', 6, 760, 295);
    place(state, 'home', 7, 900, 380);
    place(state, 'away', 1, PITCH.x + PITCH.w - 16, GOAL_CY);
    place(state, 'away', 2, 980, 470);
    place(state, 'away', 3, 780, 265);
    place(state, 'away', 4, 700, 605);
    place(state, 'away', 5, 720, 435);
    place(state, 'away', 6, 880, 525);
    place(state, 'away', 7, 500, 400);
    state.ball.x = cx; state.ball.y = cy;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.owner = null;
    setControlled(state, state.players.find((p) => p.team === 'home' && p.num === 7));
  }
}
