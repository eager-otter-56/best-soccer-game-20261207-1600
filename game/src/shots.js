// shots.js — the entry's staged stills, reached with ?shot=1..4.
//
// These freeze real match states and pose them for the contact sheet.
// Nothing on screen is a stage prop the game itself does not have:
// poses are the game's own body shapes (a tackle's slide, a keeper's
// dive — ball.js and ai.js set them in live play too), the pass in
// shot 2 is a real pass in flight with the real target line the game
// draws for one, the goal in shot 3 sits past the line the game's own
// goalCheck measures, with a real flight trail into the net, and its
// ticker is filed by match.js's own goal-ticker code from a real
// filed shot — no hand-written strings anywhere. The momentum strips
// are per-scene curves of different lengths and shapes, like the real
// per-second possession samples they imitate.

import { GOAL_CY, MATCH_SECONDS, PITCH, PLAYER_NAMES } from './config.js';
import { createPlayers, formationSpot, setControlled } from './players.js';
import { fileGoalTicker } from './match.js';
import { pstatOf } from './ratings.js';

// The scenes below were laid out in stage coordinates against the
// pre-v3.8 pitch (88,72 / 1104x660). SX/SY remap every authored point
// onto whatever PITCH currently says, so growing the pitch carries
// every actor, ball and trail point with it — the compositions are
// pitch-relative even though the numbers were written absolute.
const OLD = { x: 88, y: 72, w: 1104, h: 660 };
const SX = (x) => PITCH.x + ((x - OLD.x) / OLD.w) * PITCH.w;
const SY = (y) => PITCH.y + ((y - OLD.y) / OLD.h) * PITCH.h;
const pt = (x, y) => [SX(x), SY(y)];

function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0,
    vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null,
    trail: [], targetLine: null, targetLineT: 0, noTrapUntil: 0,
  };
}

// The momentum strip, seeded per scene: `samples` points (a live match
// files one per second, so a still late in a match carries more of
// them), a smooth random walk around a mild home `trend`, with `amp`
// scaling how dramatic the swings are — an early 0-0 is nearly flat.
function seedMomentum(state, seed, samples, amp, trend) {
  let s = seed * 7919 + 13;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  let v = 0;
  state.momentum = [];
  for (let i = 0; i < samples; i++) {
    v += (rnd() - 0.5) * 0.55;
    v = Math.max(-1, Math.min(1, v * 0.86 + trend * 0.1));
    state.momentum.push(v * amp);
  }
}

// Lay one player out on the pitch: position, facing, a pose if the
// scene needs one, and a run phase so his limbs are mid-stride.
function place(state, team, role, idx, x, y, dir, pose) {
  const same = state.players.filter((q) => q.team === team && q.role === role);
  const p = same[Math.min(idx, same.length - 1)];
  if (!p) return null;
  p.x = x; p.y = y; p.dir = dir;
  p.runPhase = (x * 0.11 + y * 0.07) % (Math.PI * 2);
  if (pose) { p.pose = pose; p.poseT = 99; } // the still holds the pose
  return p;
}

// Everyone at formation shape, leaned toward `ballXFrac` of the pitch
// (the game's own formationSpot shifts the block with the ball), ball
// owned by `owner`. The scenes' place() calls then move the actors of
// the moment; this only seats the other men plausibly.
function poseKickoff(state, ballXFrac, owner) {
  const ballX = PITCH.x + PITCH.w * ballXFrac;
  const slotOf = { home: 0, away: 0 };
  for (const p of state.players) {
    const s = formationSpot(p.team, slotOf[p.team]++, ballX);
    p.x = s.x; p.y = s.y;
    p.dir = p.team === 'home' ? 0 : Math.PI;
    p.runPhase = (p.x * 0.11 + p.y * 0.07) % (Math.PI * 2);
  }
  const b = state.ball;
  b.x = PITCH.x + PITCH.w / 2; b.y = PITCH.y + PITCH.h / 2; b.z = 0;
  b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
  b.targetLine = null; b.targetLineT = 0;
  b.owner = owner || null;
}

// File a shot record the way main.js does when a real shot is struck,
// so the goal banner and ticker describe a shot that "happened".
function fileShot(state, shooter, speed, xg, assist) {
  state.lastShot = {
    shooter, team: shooter.team, at: state.now,
    speedKmh: Math.round(speed * 0.31), xg,
    assist: assist || null,
  };
}

export function applyShot(state, n) {
  n = Number(n);
  state.players = createPlayers();
  state.ball = createBall();
  state.phase = 'play'; state.phaseT = 0;
  state.shotMode = String(n);
  state.time = 0; state.now = 90; // a frozen clock: the LIVE dot stays lit
  state.scoreHome = 0; state.scoreAway = 0;
  state.stats = {
    shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0,
    passAttHome: 0, passOkHome: 0, passAttAway: 0, passOkAway: 0,
    tackHome: 0, tackAway: 0,
  };
  state.lastPass = null; state.lastShot = null;
  state.goalScorer = null; state.goalInfo = null;
  state.goalLog = [];
  state.pstats = {};
  state.ticker = null;
  state.momentum = [];

  if (n === 1) {
    // THE COVER — the leaders picking the lock at 3-2, deep in the
    // match: not a scramble but the move itself, caught mid-flight.
    // The home No.5 has threaded the through ball and it is travelling
    // — the game's own dashed target line under it, its dotted trail
    // behind it — toward the No.7, already a stride behind the away
    // back line and sprinting onto his lead point. An away midfielder
    // is a yard off the passer, too late to close the lane; the two
    // nearest defenders are turning to chase; the keeper is off his
    // line, set for what comes next. The score is the one the
    // full-time log adds up to: RYO's 2:52 winner (shot 3) already
    // happened, so this is the leaders hunting a fourth at 2:58 —
    // stats sit between shot 3's and full time's, telemetry counts
    // included, every figure non-decreasing along the match's clock.
    state.time = 178; state.scoreHome = 3; state.scoreAway = 2;
    state.stats = {
      shotsHome: 12, shotsAway: 8, possHome: 92, possAway: 86,
      passAttHome: 40, passOkHome: 30, passAttAway: 37, passOkAway: 26,
      tackHome: 5, tackAway: 7,
    };
    seedMomentum(state, 3, 56, 1, 0.5);
    poseKickoff(state, 0.7, null);
    const passer = place(state, 'home', 'MF', 0, ...pt(740, 480), -0.45, null);
    const runner = place(state, 'home', 'FW', 0, ...pt(1052, 315), 0.1, null);
    runner.stamina = 61; // the tank the telemetry strip reports for the man on the move
    place(state, 'home', 'MF', 1, ...pt(655, 295), 0.3, null);
    place(state, 'home', 'DF', 0, ...pt(300, 300), 0, null);
    place(state, 'home', 'DF', 1, ...pt(330, 520), 0, null);
    place(state, 'home', 'DF', 2, ...pt(420, 402), 0, null);
    place(state, 'home', 'GK', 0, ...pt(122, 402), 0, null);
    place(state, 'away', 'MF', 0, ...pt(706, 420), 1.05, null); // pressing the passer, a beat late
    place(state, 'away', 'DF', 0, ...pt(990, 252), 0.8, null); // turning to chase the runner
    place(state, 'away', 'DF', 1, ...pt(1018, 398), -1.2, null);
    place(state, 'away', 'DF', 2, ...pt(988, 538), Math.PI, null);
    place(state, 'away', 'MF', 1, ...pt(872, 520), -0.5, null); // recovering toward the lane
    place(state, 'away', 'FW', 0, ...pt(615, 565), -0.9, null);
    place(state, 'away', 'GK', 0, ...pt(1150, 378), Math.PI, null); // off his line, set
    setControlled(state, runner);
    // The pass itself: struck a blink ago from the No.5, skimming
    // along the line to the runner's lead point, target line lit the
    // way the game lights it, trail dotted behind it.
    const b = state.ball;
    b.owner = null;
    b.x = SX(905); b.y = SY(397); b.z = 3;
    b.vx = 500; b.vy = -255; b.vz = 30;
    b.lastTouch = 'home';
    b.trail = [
      { x: SX(800), y: SY(449), z: 1 }, { x: SX(838), y: SY(428), z: 2 },
      { x: SX(872), y: SY(412), z: 2 }, { x: SX(905), y: SY(397), z: 3 },
    ];
    b.targetLine = { x1: passer.x, y1: passer.y, x2: SX(1095), y2: SY(300) };
    b.targetLineT = 0.45;
    state.lastPass = { from: passer, to: runner, team: 'home', at: state.now };
  } else if (n === 2) {
    // THE SHAPE — the match 47 seconds old and still 0-0, told as one
    // real moment: the home midfielder has just played the through
    // ball and it is IN FLIGHT, the game's own dashed target line
    // under it, the No.9 sprinting onto it behind the line while the
    // nearest away midfielder presses across the lane. Everyone else
    // holds the 3-2-1 shape, so the formation still reads — but
    // nobody is standing in a parade line waiting for the whistle.
    state.time = 47; state.scoreHome = 0; state.scoreAway = 0;
    state.stats = {
      shotsHome: 1, shotsAway: 1, possHome: 25, possAway: 22,
      passAttHome: 9, passOkHome: 7, passAttAway: 8, passOkAway: 6,
      tackHome: 1, tackAway: 1,
    };
    seedMomentum(state, 1, 47, 0.25, 0); // an even start: nearly flat
    poseKickoff(state, 0.55, null);
    const passer = place(state, 'home', 'MF', 1, ...pt(672, 326), 0.1, null);
    const runner = place(state, 'home', 'FW', 0, ...pt(1006, 292), 0.05, null);
    runner.stamina = 96; // 47 seconds in, the legs the telemetry strip reports are fresh
    place(state, 'home', 'MF', 0, ...pt(520, 470), 0, null);
    place(state, 'home', 'DF', 0, ...pt(250, 250), 0, null);
    place(state, 'home', 'DF', 1, ...pt(280, 402), 0, null);
    place(state, 'home', 'DF', 2, ...pt(250, 560), 0, null);
    place(state, 'home', 'GK', 0, ...pt(122, 402), 0, null);
    place(state, 'away', 'MF', 0, ...pt(838, 330), Math.PI - 0.5, null); // pressing the lane
    place(state, 'away', 'MF', 1, ...pt(880, 500), Math.PI, null);
    place(state, 'away', 'DF', 0, ...pt(1050, 250), Math.PI, null);
    place(state, 'away', 'DF', 1, ...pt(1085, 380), Math.PI, null);
    place(state, 'away', 'DF', 2, ...pt(1050, 540), Math.PI, null);
    place(state, 'away', 'FW', 0, ...pt(760, 560), Math.PI, null);
    place(state, 'away', 'GK', 0, ...pt(1158, 402), Math.PI, null);
    setControlled(state, runner);
    // The pass itself: struck a blink ago, halfway to the runner's
    // lead point, target line lit the way the game lights it.
    const b = state.ball;
    b.owner = null;
    b.x = SX(742); b.y = SY(316); b.z = 4;
    b.vx = 430; b.vy = -44; b.vz = 60;
    b.lastTouch = 'home';
    b.targetLine = { x1: passer.x, y1: passer.y, x2: SX(918), y2: SY(298) };
    b.targetLineT = 0.45;
    state.lastPass = { from: passer, to: runner, team: 'home', at: state.now };
  } else if (n === 3) {
    // THE GOAL — the winner at 2:52, caught the frame AFTER it crosses:
    // the ball is in the net, past the depth the game's own goalCheck
    // measures (GOAL_DEPTH from the line), its flight trail dotted
    // into the netting, the keeper beaten mid-dive below it. The
    // banner says GOAL! and the scorer's name; every figure — the
    // 104 km/h strike, the xG, the assist — rides in the ticker,
    // filed by match.js's own ticker code from the filed shot below.
    state.phase = 'goal'; state.phaseT = 1.2;
    state.time = 172; state.scoreHome = 3; state.scoreAway = 2;
    state.stats = {
      shotsHome: 11, shotsAway: 7, possHome: 90, possAway: 82,
      passAttHome: 38, passOkHome: 29, passAttAway: 35, passOkAway: 25,
      tackHome: 5, tackAway: 6,
    };
    seedMomentum(state, 7, 56, 1, 0.55);
    poseKickoff(state, 0.66, null);
    const scorer = place(state, 'home', 'FW', 0, ...pt(1010, 380), 0, null);
    scorer.stamina = 64; // the strip reports the scorer's tank during the celebration
    const assist = place(state, 'home', 'MF', 1, ...pt(830, 470), 0.5, null);
    place(state, 'home', 'MF', 0, ...pt(760, 300), 0, null);
    place(state, 'home', 'DF', 0, ...pt(300, 300), 0, null);
    place(state, 'home', 'DF', 1, ...pt(330, 520), 0, null);
    place(state, 'home', 'DF', 2, ...pt(420, 402), 0, null);
    place(state, 'home', 'GK', 0, ...pt(122, 402), 0, null);
    place(state, 'away', 'GK', 0, ...pt(1172, 452), Math.PI, 'dive');
    place(state, 'away', 'DF', 0, ...pt(1080, 330), Math.PI, null);
    place(state, 'away', 'DF', 1, ...pt(1060, 500), Math.PI, null);
    place(state, 'away', 'MF', 0, ...pt(950, 350), Math.PI, null);
    place(state, 'away', 'MF', 1, ...pt(920, 520), Math.PI, null);
    place(state, 'away', 'FW', 0, ...pt(700, 402), Math.PI, null);
    setControlled(state, scorer);
    state.goalScorer = 'home';
    fileShot(state, scorer, 335, 0.41, assist);
    state.goalInfo = {
      player: scorer, team: 'home', time: state.time,
      speedKmh: state.lastShot.speedKmh, xg: state.lastShot.xg,
      assist: state.lastShot.assist,
    };
    const b = state.ball;
    b.owner = null;
    b.x = PITCH.x + PITCH.w + 26; b.y = GOAL_CY - 12; b.z = 8;
    b.vx = 0; b.vy = 0; b.vz = 0;
    b.lastTouch = 'home';
    b.trail = [
      { x: SX(1030), y: SY(384), z: 3 }, { x: SX(1090), y: SY(386), z: 6 },
      { x: SX(1150), y: SY(388), z: 8 }, { x: PITCH.x + PITCH.w + 26, y: GOAL_CY - 12, z: 8 },
    ];
    fileGoalTicker(state); // the game's own ticker text for this goal
    state.ticker.until = 1e9; // the still holds the frame
  } else {
    // FULL TIME — the cup final won 3-2: the panel carries the score,
    // the stats and the cup run as round badges, the winning end
    // celebrates behind it, and the broadcast furniture (LIVE,
    // momentum, radar) is down, as it is in a finished match.
    // Possession seconds sum to the 180 the match actually lasted.
    state.phase = 'fulltime'; state.phaseT = 1;
    state.time = MATCH_SECONDS; state.scoreHome = 3; state.scoreAway = 2;
    state.stats = {
      shotsHome: 12, shotsAway: 9, possHome: 94, possAway: 86,
      passAttHome: 41, passOkHome: 31, passAttAway: 38, passOkAway: 27,
      tackHome: 5, tackAway: 7,
    };
    // The scorer log the full-time panel reads: five goals that add
    // up to 3-2, the last of them the 2:52 winner shot 3 celebrates.
    const log = (team, num, time) => ({ team, num, name: PLAYER_NAMES[team][num], time });
    state.goalLog = [
      log('home', 7, 52), log('away', 7, 72), log('home', 5, 107),
      log('away', 6, 140), log('home', 7, 172),
    ];
    // The per-player record the full-time ratings are computed from
    // (ratings.js): staged in exactly the shape live play files, and
    // it adds up — each side's attempts, completions, tackles and
    // shots sum to the team figures staged above; the goals are the
    // log's own (RYO's second is the 2:52 winner, struck from the
    // 0.41 xG chance shot 3's ticker quotes; REO assisted it, as
    // that ticker says); each keeper's faced sheet is the goals'
    // xG plus the xG of the shots he saved. The ratings themselves
    // are computed by the same function a live match ends with —
    // nothing on the panel is a typed-in number.
    const rec = (team, num, stamina, fields) => {
      const p = state.players.find((q) => q.team === team && q.num === num);
      if (!p) return;
      p.stamina = stamina;
      Object.assign(pstatOf(state, p), fields);
    };
    // home — 41 att / 31 ok / 5 tack / 12 shots / 2.20 team xG
    rec('home', 1, 88, { passAtt: 4, passOk: 3, saves: 4, xgFaced: 1.08 });
    rec('home', 2, 72, { passAtt: 5, passOk: 4, tackles: 2 });
    rec('home', 3, 77, { passAtt: 5, passOk: 4, tackles: 1 });
    rec('home', 4, 74, { passAtt: 4, passOk: 3, tackles: 1 });
    rec('home', 5, 66, { passAtt: 9, passOk: 7, tackles: 1, shots: 5, xg: 0.86, goals: 1, goalsXg: 0.34, assists: 1, keyPasses: 1 });
    rec('home', 6, 71, { passAtt: 8, passOk: 6, shots: 2, xg: 0.22, assists: 1, keyPasses: 2 });
    rec('home', 7, 58, { passAtt: 6, passOk: 4, shots: 5, xg: 1.12, goals: 2, goalsXg: 0.69, keyPasses: 1 });
    // away — 38 att / 27 ok / 7 tack / 9 shots / 1.29 team xG
    rec('away', 1, 90, { passAtt: 5, passOk: 4, saves: 5, xgFaced: 1.84 });
    rec('away', 2, 79, { passAtt: 5, passOk: 3, tackles: 2 });
    rec('away', 3, 75, { passAtt: 5, passOk: 3, tackles: 2 });
    rec('away', 4, 76, { passAtt: 4, passOk: 3, tackles: 1 });
    rec('away', 5, 27, { passAtt: 8, passOk: 6, tackles: 1, shots: 2, xg: 0.16, assists: 1, keyPasses: 2 });
    rec('away', 6, 69, { passAtt: 6, passOk: 4, tackles: 1, shots: 3, xg: 0.48, goals: 1, goalsXg: 0.26, keyPasses: 1 });
    rec('away', 7, 63, { passAtt: 5, passOk: 4, shots: 4, xg: 0.65, goals: 1, goalsXg: 0.31, assists: 1, keyPasses: 1 });
    seedMomentum(state, 5, 56, 1, 0.45);
    poseKickoff(state, 0.5, null);
  }
  return state;
}
