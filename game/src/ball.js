// Ball physics and kicks: linear-ish friction with a minimum roll speed,
// a pseudo-height (z) for rising shots, goal-line detection that runs
// before any goalkeeper collision, and lead passes / tackles.
import { BALL_FRICTION, BALL_MIN_ROLL, BALL_R, GOAL_DEPTH, GOAL_Y0, GOAL_Y1, GOAL_CY, GOAL_Z_MAX, PASS_SPEED, PITCH, PITCH_K, SHOT_SPEED, TACKLE_COOLDOWN, TACKLE_RANGE, TRAP_SPEED } from './config.js';
import { pstatOf } from './ratings.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2,
    vx: 0, vy: 0, z: 0, vz: 0,
    owner: null, // the player dribbling it, or null while it travels
    lastTouch: 'home', // who touched it last (decides throw-ins / corners)
    noTrapUntil: 0, // kicker may not instantly re-trap his own kick
    trail: [], // dotted flight-trail points while the ball is airborne
    targetLine: null, // {x1,y1,x2,y2} pass-target line, drawn for one beat
    targetLineT: 0,
  };
}

export function ballSpeed(b) { return Math.hypot(b.vx, b.vy); }

// The running counts the broadcast telemetry strip (telemetry.js)
// reads: every pass a side plays is filed here as an attempt, and the
// trap in updateBall below settles it — completed when a teammate is
// the next man to collect the ball, lost when an opponent is. A tackle
// that pops the ball loose is a press won. Nothing here invents a
// number: each figure on the strip is one of these counts or a ratio
// of two of them.
export function filePass(state, team, player) {
  if (team === 'home') state.stats.passAttHome++; else state.stats.passAttAway++;
  if (player) pstatOf(state, player).passAtt++;
  state._passFlight = { team, from: player || null };
}

export function countTackle(state, team, player) {
  if (team === 'home') state.stats.tackHome++; else state.stats.tackAway++;
  if (player) pstatOf(state, player).tackles++;
}

// A kick: free the ball with a velocity and a little height for shots.
export function kickBall(state, ball, vx, vy, zKick) {
  ball.owner = null;
  ball.vx = vx; ball.vy = vy;
  ball.z = 0; ball.vz = zKick || 0;
  ball.noTrapUntil = state.now + 0.18;
  ball.trail = [];
}

function nearestTeammate(state, passer, leadSeconds, toward, excludeGk) {
  // The most open teammate: furthest from his nearest opponent, with a
  // bonus for forward progress. Returns {player, tx, ty} with a lead point
  // ahead of the receiver's run, so the pass meets him where he is going.
  // For the USER's passes the keeper is not a candidate — a J press
  // that turns around and finds your own goalie is a misclick, not a
  // tactic; the CPU keeps him as a build-up outlet, which is ordinary
  // football. When `toward` (a clicked point) is given, alignment with
  // that direction counts too: the pass goes to the best-placed man
  // the click was actually aimed at.
  let best = null, bestScore = -Infinity;
  const tdx = toward ? toward.x - passer.x : 0;
  const tdy = toward ? toward.y - passer.y : 0;
  const td = Math.hypot(tdx, tdy) || 1;
  for (const p of state.players) {
    if (p.team !== passer.team || p === passer) continue;
    if (excludeGk && p.role === 'GK') continue;
    let nearestFoe = Infinity;
    for (const f of state.players) {
      if (f.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, Math.hypot(f.x - p.x, f.y - p.y));
    }
    const forward = (p.x - passer.x) * (passer.team === 'home' ? 1 : -1);
    let score = nearestFoe + forward * 0.35;
    if (toward) {
      const px = p.x - passer.x, py = p.y - passer.y;
      const pd = Math.hypot(px, py) || 1;
      const align = (px * tdx + py * tdy) / (pd * td); // 1 = dead ahead of the click
      score += Math.max(0, align) * 170;
    }
    if (score > bestScore) { bestScore = score; best = p; }
  }
  if (!best) return null;
  return { player: best, tx: best.x + best.vx * leadSeconds, ty: best.y + best.vy * leadSeconds };
}

function playPass(state, passer, pick) {
  const ball = state.ball;
  const dx = pick.tx - ball.x, dy = pick.ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(PASS_SPEED, Math.max(320 * PITCH_K, d * 1.7));
  ball.lastTouch = passer.team;
  filePass(state, passer.team, passer);
  // Remember who fed whom: if the receiver shoots at once, the goal
  // banner can credit the assist as well as the scorer (match.js).
  state.lastPass = { from: passer, to: pick.player, team: passer.team, at: state.now };
  kickBall(state, ball, (dx / d) * speed, (dy / d) * speed, 0);
  ball.targetLine = { x1: passer.x, y1: passer.y, x2: pick.tx, y2: pick.ty };
  ball.targetLineT = 0.45;
  state.audio.kick(0.5);
  return true;
}

// J: pass to the most open teammate, led ahead of his run. The user's
// own J passes `forUser` — his keeper is not a candidate (see above).
export function doPass(state, passer, forUser) {
  if (state.ball.owner !== passer) return false;
  const pick = nearestTeammate(state, passer, 0.42, null, !!forUser);
  if (!pick) return false;
  return playPass(state, passer, pick);
}

// Left-click: pass toward the clicked point — the best-placed teammate
// in that direction, which is what the click always promised (README).
export function doPassToward(state, passer, tx, ty) {
  if (state.ball.owner !== passer) return false;
  const pick = nearestTeammate(state, passer, 0.42, { x: tx, y: ty }, true);
  if (!pick) return false;
  return playPass(state, passer, pick);
}

// The broadcast numbers for a shot, worked out at the moment it leaves
// the boot: a speed in km/h (the pitch reads as roughly 40 m long, so a
// full-power strike comes out a shade over 100) and a simple expected-
// goals figure from the distance and the angle the goal mouth subtends.
export function shotFigures(ball, shooter, power) {
  const goalX = shooter.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const speedPx = SHOT_SPEED * power;
  const speedKmh = Math.round(speedPx * 0.13 / PITCH_K);
  const dGoal = Math.hypot(goalX - ball.x, GOAL_CY - ball.y);
  const a1 = Math.atan2(GOAL_Y0 - ball.y, goalX - ball.x);
  const a2 = Math.atan2(GOAL_Y1 - ball.y, goalX - ball.x);
  let angle = Math.abs(a2 - a1);
  if (angle > Math.PI) angle = Math.PI * 2 - angle;
  const xg = Math.max(0.01, Math.min(0.95,
    0.9 * Math.exp(-dGoal / (620 * PITCH_K)) * (0.35 + 0.65 * Math.min(1, angle / 0.5))));
  return { speedKmh, xg };
}

// Where a shot is aimed: slightly toward the far post. The USER's aim
// is nudged by his mouse when it hovers over the pitch — a small assist,
// never an auto-aim — and that blend lives here so the physics below
// never reads input directly: the CPU's shots used to inherit the
// user's cursor, which made the away team's finishing depend on where
// the mouse happened to rest. main.js passes this for the user's shots
// (and both renderers predict with it); the CPU shoots at the plain
// far-post aim by passing nothing.
export function shotAimY(state, shooter) {
  let aimY = PITCH.y + PITCH.h / 2 + (shooter.team === 'home' ? -38 : 38) * PITCH_K;
  // The mouse arrives in canvas coordinates; input.js keeps a
  // world-space copy (wy) for views whose canvas is not the world
  // (the 2D REAL 11 view fits a bigger pitch onto the stage).
  const mouse = state.input && state.input.mouse;
  const my = mouse ? (mouse.wy !== undefined ? mouse.wy : mouse.y) : -1;
  if (my > PITCH.y && my < PITCH.y + PITCH.h) {
    aimY = aimY * 0.6 + my * 0.4;
  }
  return aimY;
}

// K (or Space release): shoot at the opponent goal, the ball rising off the
// turf so its shadow separates and the dotted flight trail reads at a glance.
export function doShoot(state, shooter, power, aimY) {
  const ball = state.ball;
  if (ball.owner !== shooter) return false;
  const goalX = shooter.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  if (aimY === undefined || aimY === null) {
    aimY = PITCH.y + PITCH.h / 2 + (shooter.team === 'home' ? -38 : 38) * PITCH_K;
  }
  const dx = goalX - ball.x, dy = aimY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const p = Math.max(0.45, Math.min(1, power || 0.8));
  ball.lastTouch = shooter.team;
  // File the shot away for the goal banner: who struck it, at what clock,
  // how hard, from how good a chance — and who laid it on, when the pass
  // that fed him was played to him within the last few seconds.
  const fig = shotFigures(ball, shooter, p);
  const lp = state.lastPass;
  const assist = lp && lp.to === shooter && lp.team === shooter.team && state.now - lp.at <= 6
    ? lp.from : null;
  state.lastShot = {
    player: shooter, team: shooter.team, at: state.now, time: state.time,
    speedKmh: fig.speedKmh, xg: fig.xg, assist,
  };
  // The shooter's own record (ratings.js): the shot and its quality,
  // and a key pass for the man whose ball he struck it from — the
  // same pass→shot link the assist above is read from.
  const srec = pstatOf(state, shooter);
  srec.shots++;
  srec.xg += fig.xg;
  if (assist) pstatOf(state, assist).keyPasses++;
  kickBall(state, ball, (dx / d) * SHOT_SPEED * p, (dy / d) * SHOT_SPEED * p, 260 * p);
  if (shooter.team === 'home') state.stats.shotsHome++; else state.stats.shotsAway++;
  state.audio.kick(1);
  return true;
}

// L: tackle the ball carrier. On success the ball pops loose toward open
// space and the carrier is staggered; no fouls, the game never stops.
export function doTackle(state, tackler) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team === tackler.team) return false;
  if (state.now < (tackler.tackleReady || 0)) return false;
  const carrier = ball.owner;
  if (Math.hypot(carrier.x - tackler.x, carrier.y - tackler.y) > TACKLE_RANGE + 8) return false;
  tackler.tackleReady = state.now + TACKLE_COOLDOWN;
  countTackle(state, tackler.team, tackler);
  // The body tells the story: a tackle at full sprint is a slide, a
  // standing one a lunge — the same poses the screenshot scenes use,
  // because they are the game's own moves, not stage dressing.
  const sliding = tackler.sprinting || Math.hypot(carrier.x - tackler.x, carrier.y - tackler.y) > 20;
  tackler.pose = sliding ? 'slide' : 'lunge';
  tackler.poseT = sliding ? 0.5 : 0.4;
  carrier.stagger = 0.45;
  // Pop the ball loose toward the side with the most space.
  const away = Math.atan2(ball.y - carrier.y, ball.x - carrier.x);
  const dir = away + (Math.random() - 0.5) * 1.2;
  ball.lastTouch = tackler.team;
  kickBall(state, ball, Math.cos(dir) * 260 * PITCH_K, Math.sin(dir) * 260 * PITCH_K, 0);
  state.audio.kick(0.35);
  return true;
}

// Goal-line check FIRST (before the keeper can touch it): returns 'home'
// when the away goal is breached, 'away' for the home goal, else null.
export function goalCheck(ball) {
  if (ball.z > GOAL_Z_MAX) return null; // over the bar (config) has not crossed it
  if (ball.x < PITCH.x - GOAL_DEPTH && ball.y > GOAL_Y0 && ball.y < GOAL_Y1) return 'away';
  if (ball.x > PITCH.x + PITCH.w + GOAL_DEPTH && ball.y > GOAL_Y0 && ball.y < GOAL_Y1) return 'home';
  return null;
}

export function updateBall(state, dt) {
  const ball = state.ball;
  if (ball.targetLineT > 0) ball.targetLineT -= dt;

  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner in his facing direction.
    const o = ball.owner;
    const fx = Math.cos(o.dir), fy = Math.sin(o.dir);
    ball.x = o.x + fx * (BALL_R + 13 * PITCH_K);
    ball.y = o.y + fy * (BALL_R + 13 * PITCH_K);
    ball.vx = o.vx; ball.vy = o.vy;
    ball.z = 0; ball.vz = 0;
    return;
  }

  // Free ball: linear friction, then a hard stop below the minimum roll.
  const sp = ballSpeed(ball);
  if (sp > 0) {
    const ns = Math.max(0, sp - BALL_FRICTION * dt);
    const f = ns / sp;
    ball.vx *= f; ball.vy *= f;
    if (ns < BALL_MIN_ROLL) { ball.vx = 0; ball.vy = 0; }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Pseudo-height: rise, then gravity pulls it back to the turf.
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 900 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
    // The trail stores the ball's real position, height included: each
    // renderer turns {x, y, z} into its own projection (the 2D view
    // subtracts z from the screen y, the 3D view raises the point).
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 26) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  // Trapping: a nearby player collects a slow-enough ball — but only once
  // it is down at boot height. A ball still sailing at head height (a punt,
  // a rising shot) flies over the man in its path instead of sticking to
  // him, the same height rule goalCheck uses for the goal line.
  if (state.now >= ball.noTrapUntil && ball.z <= 30) {
    for (const p of state.players) {
      if (p.stagger > 0) continue;
      // A keeper who just punted the ball away may not instantly re-collect
      // his own outlet — that loop is what froze matches (see ai.js).
      if (p.role === 'GK' && state.now < (p.noCatchUntil || 0)) continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < BALL_R + 15 * PITCH_K && ballSpeed(ball) < TRAP_SPEED) {
        ball.owner = p;
        ball.lastTouch = p.team;
        ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
        // A pass in flight is settled by this trap: it counts as
        // completed when the collecting man wears the passer's
        // colours, and as lost when he does not.
        if (state._passFlight) {
          if (p.team === state._passFlight.team) {
            if (p.team === 'home') state.stats.passOkHome++; else state.stats.passOkAway++;
            if (state._passFlight.from) pstatOf(state, state._passFlight.from).passOk++;
          }
          state._passFlight = null;
        }
        break;
      }
    }
  }
}
