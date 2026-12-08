// Tactics: the team brain. ai.js decides what the man on the ball does —
// dribble, pass, shoot, tackle — and this module decides where everybody
// else should be. It owns the formation shape and how the whole block
// slides with the ball, the phase of play each team is in, who presses
// and who covers, and the off-ball runs that give the carrier options.
// No dog-piling: at most two men ever close the ball down, and the rest
// hold a shape that is worth more than the chase.
import { FORMATIONS, GOAL_CY, PITCH, PITCH_K, TEAMS } from './config.js';
import { formationSpot, teamOf } from './players.js';

export const COUNTERPRESS_SECONDS = 2.0; // after losing the ball, two men hunt it before the block resets
// Every distance below is in pitch pixels, so each carries PITCH_K:
// on REAL 11's bigger drawing the same figure is the same number of
// metres, and in the pocket game the factor is 1 and nothing moves.
const SHAPE_PUSH_WITH_BALL = 52 * PITCH_K; // px the block steps up when its team has the ball
const SHAPE_DROP_WITHOUT_BALL = 42 * PITCH_K; // px the block drops toward its own goal without it
const WIDEN_WITH_BALL = 1.14; // lateral stretch in possession: open the pitch up
const COMPACT_WITHOUT_BALL = 0.84; // lateral squeeze out of possession: close the middle
const LATERAL_SLIDE = 0.18; // fraction of the ball's sideways offset the whole block follows
const LINE_HOLD_BEHIND_BALL = 26 * PITCH_K; // defending, the back line stays at least this far goal-side of the ball

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function slotOf(state, p) { return state.players.indexOf(p) - (p.team === 'home' ? 0 : FORMATIONS.home.length); }
function ownGoalX(teamKey) { return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w; }

function nearestFoeDistance(state, teamKey, x, y) {
  let nearest = Infinity;
  for (const f of state.players) {
    if (f.team === teamKey) continue;
    nearest = Math.min(nearest, Math.hypot(f.x - x, f.y - y));
  }
  return nearest;
}

// Phase bookkeeping, called once a tick from updateAI. A team "loses" the
// ball the moment the other side's possession begins; that timestamp is
// what opens the counter-press window for the team that just lost it.
export function updateTeamTactics(state) {
  if (!state.tactics) {
    state.tactics = { lastPossession: null, lostBallAt: { home: -Infinity, away: -Infinity } };
  }
  const t = state.tactics;
  const owner = state.ball.owner;
  if (owner) {
    if (t.lastPossession && t.lastPossession !== owner.team) {
      t.lostBallAt[t.lastPossession] = state.now;
    }
    t.lastPossession = owner.team;
  }
}

// 'possession' — our ball. 'counterpress' — we lost it under
// COUNTERPRESS_SECONDS ago and are still hunting it. 'defending' —
// settled out of possession. 'contested' — nobody has it.
export function teamPhase(state, teamKey) {
  const owner = state.ball.owner;
  if (!owner) return 'contested';
  if (owner.team === teamKey) return 'possession';
  const lostAt = state.tactics ? state.tactics.lostBallAt[teamKey] : -Infinity;
  return state.now - lostAt < COUNTERPRESS_SECONDS ? 'counterpress' : 'defending';
}

// Where a player belongs in the team shape: his formation anchor, slid
// sideways with the ball as one block, then stepped up and stretched
// with the ball, or dropped and squeezed without it. The three defenders
// share an anchor line, so the back line moves level and — while
// defending — never steps past the ball; the forward drops to the edge
// of the block instead of standing stranded upfield.
export function teamShapeTarget(state, p, phase) {
  const ball = state.ball;
  const atk = TEAMS[p.team].attack;
  const spot = formationSpot(p.team, slotOf(state, p), ball.x);
  let x = spot.x;
  let y = spot.y + (ball.y - GOAL_CY) * LATERAL_SLIDE;
  if (phase === 'possession') {
    x += atk * SHAPE_PUSH_WITH_BALL;
    y = GOAL_CY + (y - GOAL_CY) * WIDEN_WITH_BALL;
    // Weak-side width: when the ball is worked down one flank, the
    // far-side defender does NOT slide across with the block — he holds
    // the far touchline, so the switch of play always has somewhere to
    // go and the pitch stays as wide as it can be.
    if (p.role === 'DF') {
      const ballSide = Math.sign(ball.y - GOAL_CY);
      const mySide = Math.sign(spot.y - GOAL_CY);
      if (ballSide !== 0 && mySide !== 0 && ballSide !== mySide && Math.abs(ball.y - GOAL_CY) > 70 * PITCH_K) {
        y = GOAL_CY + mySide * (PITCH.h / 2 - 44);
      }
    }
  } else if (phase === 'defending' || phase === 'counterpress') {
    x -= atk * SHAPE_DROP_WITHOUT_BALL;
    y = GOAL_CY + (y - GOAL_CY) * COMPACT_WITHOUT_BALL;
    if (p.role === 'DF') {
      x = atk > 0 ? Math.min(x, ball.x - LINE_HOLD_BEHIND_BALL)
                  : Math.max(x, ball.x + LINE_HOLD_BEHIND_BALL);
    }
    if (p.role === 'FW') {
      const midX = PITCH.x + PITCH.w / 2;
      x = atk > 0 ? Math.min(x, midX + 60 * PITCH_K) : Math.max(x, midX - 60 * PITCH_K);
    }
  }
  return {
    x: clamp(x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
    y: clamp(y, PITCH.y + 26, PITCH.y + PITCH.h - 26),
  };
}

// Who closes the ball down: the nearest outfielder presses it, the
// second nearest covers. The user-controlled player is never assigned —
// his job is his own.
export function pressingAssignment(state, teamKey) {
  const ball = state.ball;
  const candidates = teamOf(state, teamKey)
    .filter((p) => p.role !== 'GK' && !p.controlled)
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  return { presser: candidates[0] || null, cover: candidates[1] || null };
}

// Where the presser runs: not the straight line at the carrier, which
// leaves every lane open behind him, but an arc that bends in from the
// goal side. Far away he aims at a point past the ball toward his own
// goal, swung out to his own side, so his path curves; close in, the
// aim settles on the ball itself and he arrives goal-side, with the
// return lane into the middle already shut by the line he took.
export function pressRunTarget(state, teamKey, p) {
  const ball = state.ball;
  const dx = ball.x - p.x, dy = ball.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 80 * PITCH_K) return { x: ball.x, y: ball.y };
  let ux = ownGoalX(teamKey) - ball.x, uy = GOAL_CY - ball.y;
  const ud = Math.hypot(ux, uy) || 1;
  ux /= ud; uy /= ud;
  // The perpendicular swing goes to whichever side the presser is
  // already on, so he bows outward first and cuts in as he arrives.
  const side = Math.sign(dx * uy - dy * ux) || 1;
  const bend = Math.min(64 * PITCH_K, d * 0.3);
  return {
    x: clamp(ball.x + ux * bend * 0.45 + -uy * side * bend * 0.4, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: clamp(ball.y + uy * bend * 0.45 + ux * side * bend * 0.4, PITCH.y + 20, PITCH.y + PITCH.h - 20),
  };
}

// The cover man's spot: goal-side of the ball, on the line to his own
// goal, near enough to step in if the presser is beaten and placed to
// cut the forward pass rather than chase the man. During the
// counter-press window he closes right up behind the presser instead.
export function coverShadowTarget(state, teamKey, closeUp) {
  const ball = state.ball;
  const dx = ownGoalX(teamKey) - ball.x;
  const dy = GOAL_CY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const reach = closeUp ? Math.min(38 * PITCH_K, d * 0.3) : Math.min(105 * PITCH_K, d * 0.45);
  return { x: ball.x + (dx / d) * reach, y: ball.y + (dy / d) * reach };
}

// Keep the passing lanes open: if a teammate is already standing where
// this man is headed, shade the target away from him — two men on the
// same spot are one option, not two. Applied to shape, cover and
// support targets (never to the presser: his target is the ball,
// wherever it is).
export function spacedTarget(state, p, t) {
  let x = t.x, y = t.y;
  for (const q of state.players) {
    if (q === p || q.team !== p.team) continue;
    const dx = x - q.x, dy = y - q.y;
    const d = Math.hypot(dx, dy);
    if (d < 34 * PITCH_K && d > 0.01) {
      x = q.x + (dx / d) * 34 * PITCH_K;
      y = q.y + (dy / d) * 34 * PITCH_K;
    }
  }
  return {
    x: clamp(x, PITCH.x + 24, PITCH.x + PITCH.w - 24),
    y: clamp(y, PITCH.y + 22, PITCH.y + PITCH.h - 22),
  };
}

// The run an off-ball player makes while his team has the ball, or null
// when his shape spot is the right answer:
// - the forward runs in behind the deepest defender, on the diagonal
//   away from the side the carrier is working;
// - a defender stays wide and a little deep — the safe build-up outlet
//   that stretches the press sideways. (A third-man run diagonally
//   behind the carrier was tried and measured: pass receivers ended up
//   closer to their markers, not further, so it was dropped.);
// - a midfielder drops between the defenders when one of them carries
//   the ball out — the pivot making himself the spare man in the
//   build-up — and otherwise takes the triangle: level with the
//   carrier, a touch behind him, on whichever side has more room.
export function supportRunTarget(state, p) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.team !== p.team || carrier === p) return null;
  const atk = TEAMS[p.team].attack;

  if (p.role === 'FW') {
    let deepestX = atk > 0 ? -Infinity : Infinity;
    for (const f of state.players) {
      if (f.team === p.team || f.role === 'GK') continue;
      if (atk > 0 ? f.x > deepestX : f.x < deepestX) deepestX = f.x;
    }
    if (!isFinite(deepestX)) deepestX = ball.x + atk * 200 * PITCH_K;
    const channelY = carrier.y < GOAL_CY ? GOAL_CY + 128 * PITCH_K : GOAL_CY - 128 * PITCH_K;
    return {
      x: clamp(deepestX + atk * 58 * PITCH_K, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: clamp(channelY, PITCH.y + 40, PITCH.y + PITCH.h - 40),
    };
  }

  if (p.role === 'DF') {
    const spot = formationSpot(p.team, slotOf(state, p), ball.x);
    const side = spot.y < GOAL_CY ? -1 : 1;
    return {
      x: clamp(carrier.x - atk * 130 * PITCH_K, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: GOAL_CY + side * (PITCH.h / 2 - 46),
    };
  }

  if (carrier.role === 'DF') {
    // The pivot drops in: level with the middle of the back line, a
    // step behind the carrier, so the build-up has a spare man in the
    // middle instead of a midfielder marked out of it further upfield.
    const dfs = teamOf(state, p.team).filter((q) => q.role === 'DF');
    const midY = dfs.length ? dfs.reduce((s, q) => s + q.y, 0) / dfs.length : GOAL_CY;
    return {
      x: clamp(carrier.x - atk * 66 * PITCH_K, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: clamp(midY + (GOAL_CY - midY) * 0.25, PITCH.y + 34, PITCH.y + PITCH.h - 34),
    };
  }

  let best = null, bestScore = -Infinity;
  for (const side of [1, -1]) {
    const c = {
      x: carrier.x - atk * 42 * PITCH_K,
      y: clamp(carrier.y + side * 128 * PITCH_K, PITCH.y + 34, PITCH.y + PITCH.h - 34),
    };
    c.x = clamp(c.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    const score = nearestFoeDistance(state, p.team, c.x, c.y);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}
