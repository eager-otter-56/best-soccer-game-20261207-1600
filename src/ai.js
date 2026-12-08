// AI: the men with jobs. The keeper's distribution and the carrier's
// decisions — dribble, pass, shoot, tackle — live here. Where everyone
// else stands and runs is tactics.js's department: this file asks it for
// the shape, the pressing assignment and the support runs, then moves
// the players to them.
import { GOAL_CY, GOAL_W, PASS_SPEED, PITCH, PITCH_K, REAL_MODE, SHOT_RANGE, TACKLE_RANGE, TEAMS, TRAP_SPEED, playerName } from './config.js';
import { countTackle, doPass, doShoot, filePass, kickBall } from './ball.js';
import { pstatOf } from './ratings.js';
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
  const punt = d > 320 * PITCH_K;
  const speed = punt ? 660 * PITCH_K : Math.max(380 * PITCH_K, Math.min(PASS_SPEED, d * 1.8));
  ball.lastTouch = gk.team;
  filePass(state, gk.team, gk); // an outlet is a pass like any other: the strip counts it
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
  // He patrols his own mouth, however wide the mode paints it: the
  // pocket game's 150px goal gives the 62 he has always shuffled
  // across, REAL 11's true 7.32m mouth a narrower beat.
  const targetY = clamp(ball.y, GOAL_CY - (GOAL_W / 2 - 13), GOAL_CY + (GOAL_W / 2 - 13));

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

  const incoming = !ball.owner && Math.abs(ball.vx) > 380 * PITCH_K &&
    ((gk.team === 'home' && ball.vx < 0 && ball.x < PITCH.x + 230 * PITCH_K) ||
     (gk.team === 'away' && ball.vx > 0 && ball.x > PITCH.x + PITCH.w - 230 * PITCH_K));
  if (incoming) {
    // Dive toward the ball's line: a burst straight at the interception point.
    const t = clamp((goalX - ball.x) / (ball.vx || 1), 0, 0.6);
    movePlayerToward(gk, goalX + (ball.vx > 0 ? 10 : -10), clamp(ball.y + ball.vy * t, GOAL_CY - (GOAL_W / 2 + 5), GOAL_CY + (GOAL_W / 2 + 5)), dt, true);
    // The dive is a body shape, not just a direction of travel: the
    // same pose the screenshot scenes stage, struck here in live play.
    gk.pose = 'dive'; gk.poseT = Math.max(gk.poseT || 0, 0.3);
  } else {
    movePlayerToward(gk, goalX, targetY, dt, false);
  }
  // The save itself, when the ball reaches him: a ball he can get his
  // body behind. A gatherable one he catches and holds (the
  // hold-and-distribute logic above lets it go again a beat later);
  // a firm one — arriving under 620, which measured real shots do
  // after friction has had the flight at them — he can only parry,
  // turned away from goal to a flank, live for whoever reacts first.
  // Anything harder beats him clean if it is on target: before this
  // split, nothing at shot speed could be stopped at all, because the
  // only hands the keeper had were the outfield trap rule (520).
  // REAL 11's keeper guards a true-width goal, so his parry band is
  // narrower there: a firm strike beats him clean more often, which
  // the measured conversion rate (4–10% at first) said it had to.
  // The band is a ball speed, so at the bigger drawing it is the old
  // 575 carried over by PITCH_K (757), not a retune.
  const parryMax = REAL_MODE ? 757 : 620;
  if (!ball.owner && gk.stagger <= 0 && state.now >= (gk.noCatchUntil || 0) && ball.z < 60 &&
      Math.hypot(gk.x - ball.x, gk.y - ball.y) < (REAL_MODE ? 24 : 20)) {
    const sp = Math.hypot(ball.vx, ball.vy);
    const goalbound = gk.team === 'home' ? ball.vx < 0 : ball.vx > 0;
    if ((goalbound && sp < parryMax) || sp < TRAP_SPEED) {
      // The keeper's record (ratings.js): a save is credited once
      // per shot, and only against a shot the game actually filed —
      // gathering a back-pass or a loose roller is not a save. The
      // shot's xG goes on his faced sheet, so the full-time rating
      // can price the goals his hands prevented.
      const ls = state.lastShot;
      if (ls && ls.team !== gk.team && !ls.gkCredited && state.now - ls.at < 6) {
        ls.gkCredited = true;
        const grec = pstatOf(state, gk);
        grec.saves++;
        grec.xgFaced += ls.xg;
      }
      if (sp > 300 * PITCH_K && goalbound && (!state.ticker || state.now > state.ticker.until - 1.2)) {
        setTicker(state, `BIG SAVE — ${TEAMS[gk.team].short} GK ${playerName(gk)}`,
          `${TEAMS[gk.team].name} KEEPER DENIES THE SHOT`, TEAMS[gk.team].color, 3.0);
      }
      if (sp < TRAP_SPEED) {
        ball.owner = gk;
        ball.lastTouch = gk.team;
        ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
      } else {
        // Parried: back out the way it came, bent toward a touchline.
        const awayX = gk.team === 'home' ? 1 : -1;
        const sideY = ball.y < GOAL_CY ? -1 : 1;
        ball.vx = awayX * sp * 0.28;
        ball.vy = sideY * 230 * PITCH_K;
        ball.vz = 130;
        ball.noTrapUntil = state.now + 0.2;
        gk.noCatchUntil = state.now + 0.5; // he does not gather his own parry
        gk.pose = 'dive'; gk.poseT = 0.45;
        state.audio.kick(0.7);
      }
    }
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
  if (d >= TACKLE_RANGE || Math.random() >= dt * rate) return;
  // Same body language as the user's own tackle (ball.js): sprinting
  // in means a slide, arriving upright means a lunge.
  tackler.pose = tackler.sprinting ? 'slide' : 'lunge';
  tackler.poseT = tackler.sprinting ? 0.5 : 0.4;
  countTackle(state, tackler.team, tackler);
  carrier.stagger = 0.4;
  const ball = state.ball;
  ball.lastTouch = tackler.team;
  ball.owner = null;
  const dir = Math.atan2(ball.y - carrier.y, ball.x - carrier.x) + (Math.random() - 0.5);
  ball.vx = Math.cos(dir) * 240 * PITCH_K; ball.vy = Math.sin(dir) * 240 * PITCH_K;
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
      const pressed = presser && Math.hypot(presser.x - carrier.x, presser.y - carrier.y) < 70 * PITCH_K;
      if (dGoal < SHOT_RANGE && Math.random() < dt * 1.4) doShoot(state, carrier, 0.85);
      else if (pressed && Math.random() < dt * 2.2) doPass(state, carrier);
      else movePlayerToward(carrier, goalX + 30 * PITCH_K, goalY + (carrier.y - goalY) * 0.4, dt, dGoal > 420 * PITCH_K);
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

// The goal celebration: for the 2.6 seconds the banner is up, the
// scoring side does not freeze mid-stride (it used to — every outfield
// updater bails outside 'play'). The scorer jogs for the corner flag
// and the men near him run in to mob him; the rest hold their spots,
// and the beaten side stands where the goal left them.
function celebrate(state, dt) {
  const team = state.goalScorer;
  if (!team) return;
  const scorer = (state.goalInfo && state.goalInfo.player) ||
    state.players.find((p) => p.team === team && p.role === 'FW');
  if (!scorer) return;
  const atk = TEAMS[team].attack;
  const cornerX = atk > 0 ? PITCH.x + PITCH.w - 34 : PITCH.x + 34;
  const cornerY = scorer.y < GOAL_CY ? PITCH.y + 34 : PITCH.y + PITCH.h - 34;
  movePlayerToward(scorer, cornerX, cornerY, dt, false);
  let k = 0;
  for (const p of teamOf(state, team)) {
    if (p === scorer || p.role === 'GK') continue;
    const d = Math.hypot(p.x - scorer.x, p.y - scorer.y);
    if (d < 330) {
      const a = (k++ / 6) * Math.PI * 2 + 0.5;
      movePlayerToward(p, scorer.x + Math.cos(a) * 58, scorer.y + Math.sin(a) * 58, dt, d > 130);
    }
  }
}

export function updateAI(state, dt) {
  updateTeamTactics(state);
  updateGoalkeeper(state, goalkeeperOf(state, 'home'), dt);
  updateGoalkeeper(state, goalkeeperOf(state, 'away'), dt);
  if (state.phase === 'goal') { celebrate(state, dt); return; }
  updateCpuOutfield(state, dt);
  updateHomeTeammates(state, dt);
}
