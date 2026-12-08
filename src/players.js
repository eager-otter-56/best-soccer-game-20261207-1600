// Players: creation, formation anchors, acceleration + inertia movement,
// stamina, and the controlled-player switch with its anti-flicker lock.
import { EXHAUSTED_MULT, FORMATIONS, GOAL_CY, PITCH, PITCH_K, PLAYER_R, SPRINT_DRAIN, SPRINT_MULT, SPRINT_REGEN, STAMINA_MAX, SWITCH_LOCK, TEAMS } from './config.js';

export function formationSpot(team, slot, ballX) {
  // Formation anchor for a slot, shifted with the ball so the team leans
  // toward play instead of standing on painted spots.
  const f = FORMATIONS[team][slot];
  const shift = Math.max(-0.14, Math.min(0.14, (ballX - (PITCH.x + PITCH.w / 2)) / PITCH.w * 0.5));
  const fx = team === 'home' ? f.fx + shift : 1 - f.fx - shift;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.fy * PITCH.h, speed: f.speed, role: f.role, num: f.num };
}

export function createPlayers() {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    for (let i = 0; i < FORMATIONS[teamKey].length; i++) {
      const spot = formationSpot(teamKey, i, PITCH.x + PITCH.w / 2);
      players.push({
        id: `${teamKey}${i}`, team: teamKey, role: spot.role, num: spot.num,
        x: spot.x, y: spot.y, vx: 0, vy: 0,
        dir: teamKey === 'home' ? 0 : Math.PI, // facing the opponent goal
        pose: null, poseT: 0, // a tackle's slide/lunge or a keeper's dive, lived briefly
        runPhase: 0, // leg-swing cycle, advanced by the ground he covers
        speed: spot.speed, stamina: STAMINA_MAX,
        stagger: 0, tackleReady: 0, controlled: false,
        releaseAt: 0, // GK only: when a held ball must be distributed
        noCatchUntil: 0, // GK only: brief no-recollect window after an outlet
        sprinting: false,
      });
    }
  }
  return players;
}

export function teamOf(state, teamKey) { return state.players.filter((p) => p.team === teamKey); }
export function goalkeeperOf(state, teamKey) { return state.players.find((p) => p.team === teamKey && p.role === 'GK'); }

// Move a player toward a target point with acceleration and inertia: a hard
// turn slides a little instead of snapping, which is what makes the running
// feel like running rather than a cursor.
export function movePlayerToward(p, tx, ty, dt, sprint) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let maxSpeed = p.speed * (sprint && p.stamina > 1 ? SPRINT_MULT : 1);
  if (p.stamina <= 1) maxSpeed *= EXHAUSTED_MULT;
  p.sprinting = sprint && p.stamina > 1 && d > 8;
  if (d < 6) {
    // Ease to a stop instead of jittering on the spot.
    p.vx *= Math.max(0, 1 - 10 * dt); p.vy *= Math.max(0, 1 - 10 * dt);
  } else {
    const ax = (dx / d) * 1500 * PITCH_K, ay = (dy / d) * 1500 * PITCH_K;
    p.vx += ax * dt; p.vy += ay * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > maxSpeed) { p.vx = (p.vx / sp) * maxSpeed; p.vy = (p.vy / sp) * maxSpeed; }
  }
  p.x += p.vx * dt; p.y += p.vy * dt;
  // The run cycle advances with distance covered, so a sprint strides
  // faster than a jog and a standing player's legs rest — no clock or
  // randomness involved, the phase is pure integrated movement.
  p.runPhase = (p.runPhase || 0) + (Math.hypot(p.vx, p.vy) * dt) / (22 * PITCH_K);
  if (Math.hypot(p.vx, p.vy) > 20) p.dir = Math.atan2(p.vy, p.vx);
  // Stay inside the pitch (goalkeepers may step into their goal mouth).
  const m = PLAYER_R;
  p.x = Math.max(PITCH.x - 26 + m, Math.min(PITCH.x + PITCH.w + 26 - m, p.x));
  p.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, p.y));
  // Stamina: sprinting drains it, resting refills it; empty means slower.
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(STAMINA_MAX, p.stamina + SPRINT_REGEN * dt);
}

export function updatePlayerTimers(p, dt) {
  if (p.stagger > 0) p.stagger -= dt;
  if (p.poseT > 0) {
    p.poseT -= dt;
    if (p.poseT <= 0) { p.pose = null; p.poseT = 0; }
  }
}

// The controlled player: the nearest home outfield player to the ball.
// Auto-switch only fires when the lock has expired, so a crowded scramble
// never flickers control between two players.
export function autoSwitch(state, dt) {
  state.switchLock -= dt;
  const ball = state.ball;
  const current = state.players.find((p) => p.controlled);
  if (state.switchLock > 0 || !current) return;
  let best = current, bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  const curD = Math.hypot(current.x - ball.x, current.y - ball.y);
  // Hysteresis: switch only when the other player is clearly closer.
  if (best !== current && bestD < curD - 26 * PITCH_K) setControlled(state, best);
}

export function setControlled(state, player) {
  for (const p of state.players) p.controlled = false;
  player.controlled = true;
  state.switchLock = SWITCH_LOCK;
}

export function cycleControlled(state) {
  const field = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
  const cur = field.findIndex((p) => p.controlled);
  setControlled(state, field[(cur + 1) % field.length]);
}

export function controlledPlayer(state) {
  return state.players.find((p) => p.controlled) || state.players[2];
}
