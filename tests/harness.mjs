// Headless balance harness: CPU-vs-CPU matches on a seeded RNG.
// The user-controlled home midfielder is driven by a simple CPU brain
// (dribble at goal, shoot in range, pass when pressed, otherwise take
// his tactics shape) so a full match plays out with nobody at the keys.
// Metrics, sampled twice a second of play:
//   openness  — for the carrier, his best outfield option's distance
//               to the nearest opponent (px), averaged
//   goalSide  — outfielders of the team without the ball who are
//               goal-side of it, averaged
//   gkHoldMax — the longest single stretch a keeper owned the ball (s)
//   goals     — final scores; both teams must score across the run
// Usage: node tests/harness.mjs [matches] [seed]
import { createMatch } from '../game/src/match.js';
import { updateMatch } from '../game/src/match.js';
import { updateAI } from '../game/src/ai.js';
import { updateBall, doPass, doShoot } from '../game/src/ball.js';
import { autoSwitch, controlledPlayer, movePlayerToward, updatePlayerTimers } from '../game/src/players.js';
import { teamShapeTarget } from '../game/src/tactics.js';
import { GOAL_CY, PITCH, SHOT_RANGE } from '../game/src/config.js';

// Seeded RNG (mulberry32) so a run is reproducible end to end.
let s = (Number(process.argv[3]) || 1234) >>> 0;
Math.random = () => {
  s = (s + 0x6D2B79F5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const audioStub = { kick() {}, cheer() {}, whistle() {}, ensure() {}, muted: true };
const MATCHES = Number(process.argv[2]) || 6;
const DT = 1 / 30;

let openSum = 0, openN = 0, sideSum = 0, sideN = 0;
let passOpenSum = 0, passOpenN = 0, lastPassAt = -1;
let gkHold = 0, gkHoldMax = 0;
let goalsHome = 0, goalsAway = 0, bothScored = 0;

function driveControlled(state, dt) {
  const me = controlledPlayer(state);
  if (!me || state.phase !== 'play') return;
  const ball = state.ball;
  if (ball.owner === me) {
    const goalX = PITCH.x + PITCH.w, goalY = GOAL_CY; // home attacks right
    const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
    let presser = null, pd = Infinity;
    for (const f of state.players) {
      if (f.team === 'home') continue;
      const d = Math.hypot(f.x - me.x, f.y - me.y);
      if (d < pd) { pd = d; presser = f; }
    }
    if (dGoal < SHOT_RANGE && Math.random() < dt * 1.4) doShoot(state, me, 0.85);
    else if (presser && pd < 70 && Math.random() < dt * 2.2) doPass(state, me, true);
    else movePlayerToward(me, goalX - 30, goalY + (me.y - goalY) * 0.4, dt, dGoal > 420);
  } else {
    const t = teamShapeTarget(state, me, ball.owner && ball.owner.team === 'home' ? 'possession' : 'defending');
    if (t) movePlayerToward(me, t.x, t.y, dt, false);
  }
}

function sample(state) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (carrier && carrier.role !== 'GK') {
    let best = -Infinity;
    for (const p of state.players) {
      if (p.team !== carrier.team || p === carrier || p.role === 'GK') continue;
      let nf = Infinity;
      for (const f of state.players) {
        if (f.team === carrier.team) continue;
        nf = Math.min(nf, Math.hypot(f.x - p.x, f.y - p.y));
      }
      if (nf > best) best = nf;
    }
    if (best > -Infinity) { openSum += best; openN++; }
    const defTeam = carrier.team === 'home' ? 'away' : 'home';
    const goalX = defTeam === 'home' ? PITCH.x : PITCH.x + PITCH.w;
    let n = 0;
    for (const p of state.players) {
      if (p.team !== defTeam || p.role === 'GK') continue;
      if (defTeam === 'home' ? p.x < ball.x : p.x > ball.x) n++;
    }
    void goalX;
    sideSum += n; sideN++;
  }
}

for (let m = 0; m < MATCHES; m++) {
  const state = createMatch(audioStub);
  let sampleAcc = 0;
  while (state.phase !== 'fulltime') {
    driveControlled(state, DT);
    if (state.phase === 'play') autoSwitch(state, DT);
    updateAI(state, DT);
    updateBall(state, DT);
    updateMatch(state, DT);
    const o = state.ball.owner;
    if (o && o.role === 'GK') { gkHold += DT; gkHoldMax = Math.max(gkHoldMax, gkHold); }
    else gkHold = 0;
    // Pass-receiver openness: when a pass is filed, how much grass the
    // receiver has — the figure the v3.7 harness quoted.
    const lp = state.lastPass;
    if (lp && lp.at !== lastPassAt) {
      lastPassAt = lp.at;
      let nf = Infinity;
      for (const f of state.players) {
        if (f.team === lp.team) continue;
        nf = Math.min(nf, Math.hypot(f.x - lp.to.x, f.y - lp.to.y));
      }
      if (nf < Infinity) { passOpenSum += nf; passOpenN++; }
    }
    for (const p of state.players) updatePlayerTimers(p, DT);
    if (state.phase === 'play') { sampleAcc += DT; if (sampleAcc >= 0.5) { sampleAcc = 0; sample(state); } }
  }
  goalsHome += state.scoreHome; goalsAway += state.scoreAway;
  if (state.scoreHome > 0 && state.scoreAway > 0) bothScored++;
  console.log(`match ${m + 1}: ${state.scoreHome} — ${state.scoreAway}`);
}
console.log(JSON.stringify({
  matches: MATCHES,
  openness: openN ? +(openSum / openN).toFixed(1) : null,
  passReceiverOpenness: passOpenN ? +(passOpenSum / passOpenN).toFixed(1) : null,
  goalSide: sideN ? +(sideSum / sideN).toFixed(2) : null,
  gkHoldMax: +gkHoldMax.toFixed(2),
  goalsHome, goalsAway, bothScoredMatches: bothScored,
}, null, 2));
