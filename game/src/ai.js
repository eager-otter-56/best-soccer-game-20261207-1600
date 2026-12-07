// AI: role-based CPU team and off-ball teammates. Nobody dog-piles the ball:
// each side sends at most one presser, the rest hold goal-side shape, and
// the ball carrier's teammates make runs into space instead of standing still.
import { GOAL_CY, PITCH, SHOT_RANGE } from './config.js';
import { doPass, doShoot, kickBall } from './ball.js';
import { formationSpot, goalkeeperOf, movePlayerToward, teamOf } from './players.js';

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
  // hold-and-distribute logic above lets it go again a beat later.
  if (!ball.owner && state.now >= (gk.noCatchUntil || 0) && ball.z < 60 &&
      Math.hypot(gk.x - ball.x, gk.y - ball.y) < 26 && Math.hypot(ball.vx, ball.vy) < 520) {
    ball.owner = gk;
    ball.lastTouch = gk.team;
    ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  }
}

function updateCpuOutfield(state, dt) {
  const ball = state.ball;
  const cpu = teamOf(state, 'away').filter((p) => p.role !== 'GK');
  const carrier = ball.owner;
  const goalX = PITCH.x, goalY = GOAL_CY; // away attacks the left goal
  if (carrier && carrier.team === 'away') {
    // With the ball: carrier dribbles at goal, shoots in range, passes when
    // pressed; teammates push up and offer a lane.
    for (const p of cpu) {
      if (p === carrier) {
        const dGoal = Math.hypot(goalX - p.x, goalY - p.y);
        const presser = nearestTo(teamOf(state, 'home'), p.x, p.y);
        const pressed = presser && Math.hypot(presser.x - p.x, presser.y - p.y) < 70;
        if (dGoal < SHOT_RANGE && Math.random() < dt * 1.4) { doShoot(state, p, 0.85); continue; }
        if (pressed && Math.random() < dt * 2.2) { doPass(state, p); continue; }
        movePlayerToward(p, goalX + 30, goalY + (p.y - goalY) * 0.4, dt, dGoal > 420);
      } else {
        const spot = formationSpot('away', state.players.indexOf(p) - 5, ball.x);
        // Push the formation up: attackers ahead of the ball, midfielders wide.
        movePlayerToward(p, spot.x + 60, spot.y, dt, false);
      }
    }
  } else {
    // Without the ball: one presser hunts the carrier (or the loose ball),
    // the rest drop goal-side into shape. While a keeper holds the ball
    // nobody charges him — the presser holds shape too and waits for the
    // outlet, so the box never turns into a frozen scrum.
    const presser = nearestTo(cpu, ball.x, ball.y);
    const keeperHolds = carrier && carrier.role === 'GK';
    for (const p of cpu) {
      if (p === presser && !keeperHolds) {
        movePlayerToward(p, ball.x, ball.y, dt, true);
      } else {
        const spot = formationSpot('away', state.players.indexOf(p) - 5, ball.x);
        const gx = clamp(spot.x - 40, PITCH.x + 40, PITCH.x + PITCH.w - 40);
        movePlayerToward(p, gx, spot.y, dt, false);
      }
    }
    // The presser tackles when he arrives (never the keeper: his outlet
    // is on a timer, tackling him would just restart the hold).
    if (presser && carrier && carrier.team === 'home' && carrier.role !== 'GK') {
      const d = Math.hypot(presser.x - carrier.x, presser.y - carrier.y);
      if (d < 30 && Math.random() < dt * 2.0) {
        carrier.stagger = 0.4;
        ball.lastTouch = 'away';
        ball.owner = null;
        const dir = Math.atan2(ball.y - carrier.y, ball.x - carrier.x) + (Math.random() - 0.5);
        ball.vx = Math.cos(dir) * 240; ball.vy = Math.sin(dir) * 240;
        ball.noTrapUntil = state.now + 0.2;
      }
    }
  }
}

function updateHomeTeammates(state, dt) {
  // Off-ball home players hold their shifted formation spots and make a
  // forward run when a teammate has the ball; they never all chase it.
  const ball = state.ball;
  for (const p of teamOf(state, 'home')) {
    if (p.controlled || p.role === 'GK') continue;
    const idx = state.players.indexOf(p);
    const spot = formationSpot('home', idx, ball.x);
    let tx = spot.x, ty = spot.y;
    if (ball.owner && ball.owner.team === 'home' && p.role === 'FW') {
      tx = spot.x + 90; // the forward stretches the defence
    }
    if (!ball.owner) {
      // Loose ball: the nearest home outfielder goes for it, the rest hold.
      const chaser = nearestTo(teamOf(state, 'home').filter((q) => q.role !== 'GK' && !q.controlled), ball.x, ball.y);
      if (p === chaser) { movePlayerToward(p, ball.x, ball.y, dt, true); continue; }
    }
    movePlayerToward(p, tx, ty, dt, false);
  }
}

export function updateAI(state, dt) {
  updateGoalkeeper(state, goalkeeperOf(state, 'home'), dt);
  updateGoalkeeper(state, goalkeeperOf(state, 'away'), dt);
  updateCpuOutfield(state, dt);
  updateHomeTeammates(state, dt);
}
