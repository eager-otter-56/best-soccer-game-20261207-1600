// AI: role-based CPU team and off-ball teammates. Nobody dog-piles the ball:
// each side sends at most one presser, the rest hold goal-side shape, and
// the ball carrier's teammates make runs into space instead of standing still.
import { GOAL_CY, PITCH, SHOT_RANGE } from './config.js';
import { doPass, doShoot } from './ball.js';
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

// Goalkeeper: shuffle along his line tracking the ball, dive at a fast shot.
function updateGoalkeeper(state, gk, dt) {
  const ball = state.ball;
  const goalX = gk.team === 'home' ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const targetY = clamp(ball.y, GOAL_CY - 62, GOAL_CY + 62);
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
  // Caught it (a slow ball rolls into his hands): punt it upfield.
  if (!ball.owner && Math.hypot(gk.x - ball.x, gk.y - ball.y) < 26 && Math.hypot(ball.vx, ball.vy) < 520) {
    ball.owner = gk;
    ball.lastTouch = gk.team;
    const mate = teamOf(state, gk.team).find((p) => p.role === 'MF');
    if (mate) {
      const dx = mate.x - ball.x, dy = mate.y - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      ball.owner = null;
      ball.vx = (dx / d) * 520; ball.vy = (dy / d) * 520;
      ball.noTrapUntil = state.now + 0.25;
    }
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
    // the rest drop goal-side into shape.
    const presser = nearestTo(cpu, ball.x, ball.y);
    for (const p of cpu) {
      if (p === presser) {
        movePlayerToward(p, ball.x, ball.y, dt, true);
      } else {
        const spot = formationSpot('away', state.players.indexOf(p) - 5, ball.x);
        const gx = clamp(spot.x - 40, PITCH.x + 40, PITCH.x + PITCH.w - 40);
        movePlayerToward(p, gx, spot.y, dt, false);
      }
    }
    // The presser tackles when he arrives.
    if (presser && carrier && carrier.team === 'home') {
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
