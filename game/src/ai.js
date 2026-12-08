// AI: the men with jobs. The keeper's distribution and the carrier's
// decisions — dribble, pass, shoot, tackle — live here. Where everyone
// else stands and runs is tactics.js's department: this file asks it for
// the shape, the pressing assignment and the support runs, then moves
// the players to them.
import { GOAL_CY, PITCH, SHOT_RANGE, TEAMS, playerName } from './config.js';
import { doPass, doShoot, kickBall } from './ball.js';
import { setTicker } from './match.js';
import { goalkeeperOf, movePlayerToward, teamOf } from './players.js';
import { coverShadowTarget, pressRunTarget, pressingAssignment, spacedTarget, supportRunTarget, teamPhase, teamShapeTarget, updateTeamTactics } from './tactics.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function nearestTo(list, x, y) {
  let best = null, bd = Infinity;
  for (const p of list) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// How close the nearest opponent comes to the straight line from the
// keeper to a candidate receiver — a lane with a man standing in it is
// not an outlet, however open the man at the end of it is.
function laneClearance(state, gk, to) {
  const dx = to.x - gk.x, dy = to.y - gk.y;
  const len2 = dx * dx + dy * dy || 1;
  let min = Infinity;
  for (const f of state.players) {
    if (f.team === gk.team) continue;
    let t = ((f.x - gk.x) * dx + (f.y - gk.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    min = Math.min(min, Math.hypot(f.x - (gk.x + dx * t), f.y - (gk.y + dy * t)));
  }
  return min;
}

// The keeper's outlet: play the ball to the most open outfield teammate,
// biased upfield so it leaves the box instead of dropping at a marked man's
// feet. A long outlet is a real punt — pace on it and height (z) so it
// sails over the press; a short one is a firm pass along the ground.
function distributeFromKeeper(state, gk) {
  const ball = state.ball;
  let best = null, bestScore = -Infinity;
  for (const p of teamOf(state, gk.team)) {
    if (p === gk) continue;
    let nearestFoe = Infinity;
    for (const f of state.players) {
      if (f.team === gk.team) continue;
      nearestFoe = Math.min(nearestFoe, Math.hypot(f.x - p.x, f.y - p.y));
    }
    const forward = (p.x - gk.x) * (gk.team === 'home' ? 1 : -1);
    const score = nearestFoe + laneClearance(state, gk, p) + forward * 0.4;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  if (!best) return;
  const dx = best.x - ball.x, dy = best.y - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const punt = d > 320;
  const speed = punt ? 660 : Math.max(380, Math.min(560, d * 1.8));
  ball.lastTouch = gk.team;
  kickBall(state, ball, (dx / d) * speed, (dy / d) * speed, punt ? 300 : 70);
  // Nobody traps it the instant it leaves his hands — but the window is
  // half the flight time, so the intended receiver CAN collect a short
  // outlet on arrival instead of watching it roll past his feet.
  ball.noTrapUntil = state.now + Math.min(0.35, (d / speed) * 0.5);
  gk.noCatchUntil = state.now + 1.5; // and the keeper cannot re-collect his own outlet
  state.audio.kick(punt ? 0.9 : 0.5);
}

// Goalkeeper: shuffle along his line tracking the ball, dive at a fast shot.
function updateGoalkeeper(state, gk, dt) {
  const ball = state.ball;
  const goalX = gk.team === 'home' ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const targetY = clamp(ball.y, GOAL_CY - 62, GOAL_CY + 62);

  // Holding the ball — caught it, trapped a slow roller, or took a goal
  // kick: after a short beat he MUST distribute it. The old code only
  // punted inside the catch branch (free ball, that exact frame), so a
  // keeper who gained the ball any other way — the generic trap in
  // ball.js, or a goal kick in match.js — owned it forever and the match
  // froze with the ball glued to his feet.
  if (ball.owner === gk) {
    if (!gk.releaseAt) gk.releaseAt = state.now + 0.8 + Math.random() * 0.4; // holds 0.8–1.2s
    // Step a pace out of the goal mouth while he picks the outlet.
    movePlayerToward(gk, goalX + (gk.team === 'home' ? 24 : -24), targetY, dt, false);
    if (state.now >= gk.releaseAt) {
      gk.releaseAt = 0;
      distributeFromKeeper(state, gk);
    }
    return;
  }
  gk.releaseAt = 0;

  const incoming = !ball.owner && Math.abs(ball.vx) > 380 &&
    ((gk.team === 'home' && ball.vx < 0 && ball.x < PITCH.x + 320) ||
     (gk.team === 'away' && ball.vx > 0 && ball.x > PITCH.x + PITCH.w - 320));
  if (incoming) {
    // Dive toward the ball's line: a burst straight at the interception point.
    const t = clamp((goalX - ball.x) / (ball.vx || 1), 0, 0.6);
    movePlayerToward(gk, goalX + (ball.vx > 0 ? 10 : -10), clamp(ball.y + ball.vy * t, GOAL_CY - 80, GOAL_CY + 80), dt, true);
  } else {
    movePlayerToward(gk, goalX, targetY, dt, false);
  }
  // Caught it (a slow ball rolls into his hands): he holds it, and the
  // hold-and-distribute logic above lets it go again a beat later. A
  // catch taken off a genuinely goalbound strike earns the broadcast
  // ticker its BIG SAVE line — a slow roller rolling in does not.
  if (!ball.owner && gk.stagger <= 0 && state.now >= (gk.noCatchUntil || 0) && ball.z < 60 &&
      Math.hypot(gk.x - ball.x, gk.y - ball.y) < 26 && Math.hypot(ball.vx, ball.vy) < 520) {
    const sp = Math.hypot(ball.vx, ball.vy);
    const goalbound = gk.team === 'home' ? ball.vx < 0 : ball.vx > 0;
    if (sp > 300 && goalbound && (!state.ticker || state.now > state.ticker.until - 1.2)) {
      setTicker(state, `BIG SAVE — ${TEAMS[gk.team].short} GK ${playerName(gk)}`,
        `${TEAMS[gk.team].name} KEEPER DENIES THE SHOT`, TEAMS[gk.team].color, 3.0);
    }
    ball.owner = gk;
    ball.lastTouch = gk.team;
    ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  }
}

// In possession, the carrier's teammates stop standing on their spots:
// tactics.js gives the forward a run in behind, the defenders width as
// build-up outlets and the pivot a triangle angle; anyone without a run
// holds the pushed-up shape so the team stays connected.
function supportOffBall(state, teamKey, dt) {
  const carrier = state.ball.owner;
  for (const p of teamOf(state, teamKey)) {
    if (p.role === 'GK' || p.controlled || p === carrier) continue;
    const t = spacedTarget(state, p, supportRunTarget(state, p) || teamShapeTarget(state, p, 'possession'));
    movePlayerToward(p, t.x, t.y, dt, false);
  }
}

// Out of possession, a team's off-ball men work the pressing assignment
// from tactics.js: the presser hunts the ball, the cover man takes his
// goal-side shadow (and closes right up during the counter-press
// window), and everyone else holds the dropped, compact shape. While a
// keeper holds the ball nobody charges him — the block waits for the
// outlet instead of freezing in a scrum around the box. Returns the
// presser so the caller can let him tackle when he arrives.
function defendOffBall(state, teamKey, dt) {
  const ball = state.ball;
  const phase = teamPhase(state, teamKey);
  const { presser, cover } = pressingAssignment(state, teamKey);
  const keeperHolds = ball.owner && ball.owner.role === 'GK';
  for (const p of teamOf(state, teamKey)) {
    if (p.role === 'GK' || p.controlled) continue;
    if (!keeperHolds && p === presser) {
      // The hunt is a curved run, not a beeline: tactics.js bends it in
      // from the goal side so a passing lane closes as he arrives.
      const t = pressRunTarget(state, teamKey, p);
      movePlayerToward(p, t.x, t.y, dt, true);
    } else if (!keeperHolds && p === cover) {
      const counterpressing = phase === 'counterpress';
      const t = spacedTarget(state, p, coverShadowTarget(state, teamKey, counterpressing));
      movePlayerToward(p, t.x, t.y, dt, counterpressing);
    } else {
      const t = spacedTarget(state, p, teamShapeTarget(state, p, phase === 'contested' ? 'defending' : phase));
      movePlayerToward(p, t.x, t.y, dt, false);
    }
  }
  return presser;
}

// A presser who arrives wins the ball the ugly way: it pops loose toward
// open space and the carrier is staggered. The CPU's presser goes in at
// full rate; a home teammate goes in softer — the user's own tackles
// are the main act, his teammates are the backup.
function presserTackle(state, tackler, carrier, dt, rate) {
  if (!tackler || !carrier || carrier.role === 'GK') return;
  const d = Math.hypot(tackler.x - carrier.x, tackler.y - carrier.y);
  if (d >= 30 || Math.random() >= dt * rate) return;
  carrier.stagger = 0.4;
  const ball = state.ball;
  ball.lastTouch = tackler.team;
  ball.owner = null;
  const dir = Math.atan2(ball.y - carrier.y, ball.x - carrier.x) + (Math.random() - 0.5);
  ball.vx = Math.cos(dir) * 240; ball.vy = Math.sin(dir) * 240;
  ball.noTrapUntil = state.now + 0.2;
}

function updateCpuOutfield(state, dt) {
  if (state.phase !== 'play') return; // a goal is being celebrated: everybody stops
  const ball = state.ball;
  const carrier = ball.owner;
  if (carrier && carrier.team === 'away') {
    if (carrier.role !== 'GK') {
      // The carrier's own decisions: dribble at goal, shoot in range,
      // pass when pressed. His teammates' movement is supportOffBall's.
      const goalX = PITCH.x, goalY = GOAL_CY; // away attacks the left goal
      const dGoal = Math.hypot(goalX - carrier.x, goalY - carrier.y);
      const presser = nearestTo(teamOf(state, 'home'), carrier.x, carrier.y);
      const pressed = presser && Math.hypot(presser.x - carrier.x, presser.y - carrier.y) < 70;
      if (dGoal < SHOT_RANGE && Math.random() < dt * 1.4) doShoot(state, carrier, 0.85);
      else if (pressed && Math.random() < dt * 2.2) doPass(state, carrier);
      else movePlayerToward(carrier, goalX + 30, goalY + (carrier.y - goalY) * 0.4, dt, dGoal > 420);
    }
    supportOffBall(state, 'away', dt);
    return;
  }
  const presser = defendOffBall(state, 'away', dt);
  if (carrier && carrier.team === 'home') presserTackle(state, presser, carrier, dt, 2.0);
}

function updateHomeTeammates(state, dt) {
  // The user's teammates play the same tactics as the CPU: support runs
  // when we have it, a presser and a cover man when we don't. The
  // controlled player is never moved or assigned — he is the user's.
  if (state.phase !== 'play') return;
  const carrier = state.ball.owner;
  if (carrier && carrier.team === 'home') {
    supportOffBall(state, 'home', dt);
    return;
  }
  const presser = defendOffBall(state, 'home', dt);
  if (carrier && carrier.team === 'away') presserTackle(state, presser, carrier, dt, 1.2);
}

export function updateAI(state, dt) {
  updateTeamTactics(state);
  updateGoalkeeper(state, goalkeeperOf(state, 'home'), dt);
  updateGoalkeeper(state, goalkeeperOf(state, 'away'), dt);
  updateCpuOutfield(state, dt);
  updateHomeTeammates(state, dt);
}
