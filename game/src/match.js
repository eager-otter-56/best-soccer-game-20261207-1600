// Match state: the clock, the score, kick-offs, throw-ins / goal kicks /
// corners, goal celebrations and the full-time whistle. The match always
// ends: at 03:00 the whistle blows and the FULL TIME screen takes over.
import { CUP_LABEL, FORM_LABEL, FORMATIONS, GOAL_CY, GOAL_DEPTH, MATCH_SECONDS, PITCH, STAMINA_MAX, TEAMS, playerName } from './config.js';
import { createBall, goalCheck } from './ball.js';
import { createPlayers, formationSpot, goalkeeperOf, setControlled } from './players.js';
import { pstatOf } from './ratings.js';

export function createMatch(audio) {
  const state = {
    now: 0, // wall-clock seconds since boot (drives cooldowns)
    time: 0, // match clock, seconds played
    scoreHome: 0, scoreAway: 0,
    phase: 'play', // play | goal | fulltime
    phaseT: 0,
    goalScorer: null,
    lastPass: null, // {from, to, team, at} — set by ball.js doPass
    lastShot: null, // {player, team, at, time, speedKmh, xg, assist} — ball.js doShoot
    goalInfo: null, // the settled scorer line for the goal being celebrated
    goalLog: [], // every goal, in order: {team, num, name, time} — the full-time scorer list reads this
    players: createPlayers(),
    ball: createBall(),
    audio,
    input: null, // wired by main.js
    switchLock: 0,
    powerCharge: 0,
    shotGaugeT: 0, // seconds the power gauge lingers after a shot
    shotGaugePower: 0,
    shotGaugeX: 0,
    shotGaugeY: 0,
    shotMode: null, // '1' | '2' | '3' | '4' when a ?shot= scene is showing
    stats: {
      shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0,
      // The telemetry counts (ball.js / ai.js file them): passes
      // attempted and completed per side, and presses won per side.
      passAttHome: 0, passOkHome: 0, passAttAway: 0, passOkAway: 0,
      tackHome: 0, tackAway: 0,
    },
    _passFlight: null, // the pass currently travelling, awaiting its trap (ball.js)
    pstats: {}, // the per-player record the full-time ratings read (ratings.js)
    momentum: [], // one signed sample per second of play: + home pressure, − away
    _momAcc: 0, _momT: 0, // the second currently being accumulated
    ticker: null, // {title, sub, color, until} — the broadcast lower-third
    restartNotice: '',
    restartNoticeT: 0,
  };
  resetForKickoff(state, 'home');
  setControlled(state, state.players.find((p) => p.team === 'home' && p.role === 'MF'));
  return state;
}

// The lower-third ticker: broadcast.js draws it, events here and in
// ai.js (a keeper's big save) file it. `until` is a state.now deadline.
export function setTicker(state, title, sub, color, seconds) {
  state.ticker = { title, sub, color, until: state.now + seconds };
}

export function resetForKickoff(state, kickingTeam) {
  state.goalInfo = null;
  state._passFlight = null; // a restart buries whatever pass was travelling
  setTicker(state, `COMETS vs WAVES · ${CUP_LABEL}`,
    `COM ${FORM_LABEL.home} · WAV ${FORM_LABEL.away}${state.time > 0 ? ` · ${state.scoreHome} — ${state.scoreAway}` : ''}`,
    '#ffd60a', 4.2);
  // Everyone back to formation; the kicking team's forward takes the ball.
  for (const p of state.players) {
    const idx = state.players.indexOf(p);
    const slot = p.team === 'home' ? idx : idx - FORMATIONS.home.length;
    const spot = formationSpot(p.team, slot, PITCH.x + PITCH.w / 2);
    p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0; p.stagger = 0;
    p.dir = p.team === 'home' ? 0 : Math.PI;
  }
  const fw = state.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  state.ball = createBall();
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
  state.ball.owner = fw;
  state.ball.lastTouch = kickingTeam;
  fw.x = state.ball.x - (kickingTeam === 'home' ? 26 : -26);
  fw.y = state.ball.y;
  fw.dir = kickingTeam === 'home' ? 0 : Math.PI;
}

function restartNotice(state, text) {
  state.restartNotice = text;
  state.restartNoticeT = 2.2;
}

// The ball left the pitch without a goal: throw-in, goal kick or corner,
// restarted at once so the game never stalls on a dead ball.
function handleOutOfBounds(state) {
  state._passFlight = null; // a pass that leaves the pitch never completed
  const b = state.ball;
  const giveTo = b.lastTouch === 'home' ? 'away' : 'home';
  const taker = state.players
    .filter((p) => p.team === giveTo && p.role !== 'GK')
    .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
  const crossedGoalLine = b.x < PITCH.x || b.x > PITCH.x + PITCH.w;
  if (crossedGoalLine) {
    const attacking = b.lastTouch;
    if ((attacking === 'home' && b.x > PITCH.x + PITCH.w) || (attacking === 'away' && b.x < PITCH.x)) {
      // Attacker's ball over the line: goal kick for the defending keeper.
      const gk = goalkeeperOf(state, giveTo);
      b.x = gk.x; b.y = gk.y; b.vx = 0; b.vy = 0; b.z = 0; b.owner = gk;
      restartNotice(state, 'GOAL KICK');
      return;
    }
    // Defender's touch over the line: corner, ball on the arc.
    const cx = b.x > PITCH.x + PITCH.w ? PITCH.x + PITCH.w - 12 : PITCH.x + 12;
    const cy = b.y < GOAL_CY ? PITCH.y + 12 : PITCH.y + PITCH.h - 12;
    b.x = cx; b.y = cy; b.vx = 0; b.vy = 0; b.z = 0; b.owner = taker;
    taker.x = cx; taker.y = cy;
    restartNotice(state, 'CORNER');
    return;
  }
  // Touchline: throw-in where it went out, nearest player takes it.
  b.x = Math.max(PITCH.x + 14, Math.min(PITCH.x + PITCH.w - 14, b.x));
  b.y = b.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 14 : PITCH.y + PITCH.h - 14;
  b.vx = 0; b.vy = 0; b.z = 0; b.owner = taker;
  taker.x = b.x; taker.y = b.y;
  restartNotice(state, 'THROW-IN');
}

export function updateMatch(state, dt) {
  state.now += dt;
  if (state.restartNoticeT > 0) state.restartNoticeT -= dt;
  if (state.phase === 'fulltime') return;

  if (state.phase === 'goal') {
    state.phaseT += dt;
    if (state.phaseT >= 2.6) {
      resetForKickoff(state, state.goalScorer === 'home' ? 'away' : 'home');
      state.phase = 'play';
      state.phaseT = 0;
    }
    return;
  }

  // The clock runs only while the ball is live.
  state.time += dt;
  if (state.ball.owner) {
    if (state.ball.owner.team === 'home') state.stats.possHome += dt;
    else state.stats.possAway += dt;
  }
  // Momentum: each second of play becomes one signed sample — which
  // side held the ball, and for how much of that second — so the
  // broadcast strip is the match's real flow, not a decoration.
  state._momT += dt;
  if (state.ball.owner) state._momAcc += state.ball.owner.team === 'home' ? dt : -dt;
  if (state._momT >= 1) {
    state.momentum.push(state._momAcc / state._momT);
    if (state.momentum.length > 56) state.momentum.shift();
    state._momAcc = 0; state._momT = 0;
  }

  const goal = goalCheck(state.ball);
  if (goal) {
    // A pass that travels straight in still reached its side's man —
    // the net: settle it as completed before the restart clears it.
    if (state._passFlight) {
      if (state._passFlight.team === goal) {
        if (goal === 'home') state.stats.passOkHome++; else state.stats.passOkAway++;
        if (state._passFlight.from) pstatOf(state, state._passFlight.from).passOk++;
      }
      state._passFlight = null;
    }
    if (goal === 'home') state.scoreHome++; else state.scoreAway++;
    state.goalScorer = goal;
    // Settle the scorer line for the banner: the shot that was filed
    // away in ball.js when it left the boot, if it was this team's and
    // still fresh; otherwise the team's forward takes the credit with
    // no figures attached (a deflection, a keeper's fumble).
    const ls = state.lastShot;
    if (ls && ls.team === goal && state.now - ls.at < 6) {
      state.goalInfo = {
        player: ls.player, time: ls.time,
        speedKmh: ls.speedKmh, xg: ls.xg, assist: ls.assist,
      };
    } else {
      state.goalInfo = {
        player: state.players.find((p) => p.team === goal && p.role === 'FW'),
        time: state.time, speedKmh: null, xg: null, assist: null,
      };
    }
    // File the goal in the match's scorer log — the one record both
    // the live full-time screen and the staged one read back.
    if (state.goalInfo && state.goalInfo.player) {
      state.goalLog.push({
        team: goal, num: state.goalInfo.player.num,
        name: playerName(state.goalInfo.player), time: state.goalInfo.time,
      });
      // The per-player record (ratings.js): the goal and the quality
      // of the chance it came from, the assist, and the beaten
      // keeper's faced sheet — the same figures, so the full-time
      // ratings narrate this goal exactly as the banner did. A goal
      // with no filed shot (a fumble, a deflection) files its xG as
      // 0: the record only ever holds what the game measured.
      const srec = pstatOf(state, state.goalInfo.player);
      srec.goals++;
      srec.goalsXg += state.goalInfo.xg || 0;
      if (state.goalInfo.assist) pstatOf(state, state.goalInfo.assist).assists++;
      if (state.goalInfo.xg) {
        pstatOf(state, goalkeeperOf(state, goal === 'home' ? 'away' : 'home')).xgFaced += state.goalInfo.xg;
      }
    }
    fileGoalTicker(state);
    state.phase = 'goal';
    state.phaseT = 0;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
    state.audio.cheer();
    return;
  }

  const b = state.ball;
  const out = !b.owner && (b.x < PITCH.x - GOAL_DEPTH || b.x > PITCH.x + PITCH.w + GOAL_DEPTH ||
    b.y < PITCH.y || b.y > PITCH.y + PITCH.h);
  if (out) handleOutOfBounds(state);

  if (state.time >= MATCH_SECONDS) {
    state.time = MATCH_SECONDS;
    state.phase = 'fulltime';
    state.phaseT = 0;
    state.audio.whistle();
  }
}

export function clockText(state) {
  const t = Math.max(0, Math.floor(state.time));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function secondsText(seconds) {
  const t = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

// File the goal's lower-third ticker from the settled goalInfo: the
// one place this text is built, so a live goal and the staged goal
// still (shots.js calls this too) can never tell two different stories.
export function fileGoalTicker(state) {
  const goal = state.goalScorer;
  const gi = state.goalInfo;
  setTicker(state,
    `GOAL — ${gi && gi.player ? `No.${gi.player.num} ${playerName(gi.player)}` : TEAMS[goal].name} (${TEAMS[goal].short})${gi && gi.speedKmh ? ` · ${gi.speedKmh} KM/H` : ''}`,
    goalInfoText(state) || `${TEAMS[goal].name} SCORE`,
    TEAMS[goal].color, 3.8);
}

// Just the scorer's name for the GOAL! banner itself ("No.7 RYO"):
// the banner stays slim — GOAL! plus who scored — and every figure
// (speed, xG, assist) lives in the ticker filed above, not both.
export function goalScorerText(state) {
  const gi = state.goalInfo;
  if (!gi || !gi.player) return '';
  return `No.${gi.player.num} ${playerName(gi.player)}`;
}

// The scorer line the broadcast ticker prints for a goal:
// "No.5 RYO · 02:34 · 104 KM/H · xG 0.41 · AST No.4 KAI" — the figures
// and the assist appear only when the goal really came from a filed shot.
export function goalInfoText(state) {
  const gi = state.goalInfo;
  if (!gi || !gi.player) return '';
  let s = `No.${gi.player.num} ${playerName(gi.player)} · ${secondsText(gi.time)}`;
  if (gi.speedKmh) s += ` · ${gi.speedKmh} KM/H`;
  if (gi.xg) s += ` · xG ${gi.xg.toFixed(2)}`;
  if (gi.assist) s += ` · AST No.${gi.assist.num} ${playerName(gi.assist)}`;
  return s;
}

// The full-time scorer list — "0:52 RYO (COM) · 1:12 DAN (WAV) · ..."
// — built here, once, from the goal log, so the 2D panel and the 3D
// HUD print the same line and neither keeps its own copy.
export function goalLogText(state) {
  return (state.goalLog || [])
    .map((g) => `${secondsText(g.time)} ${g.name} (${TEAMS[g.team].short})`)
    .join('  ·  ');
}

export function possessionPct(state) {
  const total = state.stats.possHome + state.stats.possAway;
  if (total <= 0) return 50;
  return Math.round((state.stats.possHome / total) * 100);
}

export function restartMatch(state) {
  state.time = 0;
  state.scoreHome = 0; state.scoreAway = 0;
  state.phase = 'play'; state.phaseT = 0;
  state.stats = {
    shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0,
    passAttHome: 0, passOkHome: 0, passAttAway: 0, passOkAway: 0,
    tackHome: 0, tackAway: 0,
  };
  state.momentum = []; state._momAcc = 0; state._momT = 0;
  // A new match starts clean, all of it: fresh legs (stamina used to
  // carry over, so match two began on match one's tired legs), no
  // leftover shot/pass bookkeeping to credit the wrong man, no stale
  // tactics clock, no half-charged gauge.
  state.lastPass = null; state.lastShot = null;
  state.goalScorer = null; state.goalInfo = null;
  state.goalLog = [];
  state.pstats = {}; // the ratings record starts over with the match
  state.tactics = null; // rebuilt by tactics.js on the next tick
  state.powerCharge = 0; state.shotGaugeT = 0;
  for (const p of state.players) {
    p.stamina = STAMINA_MAX;
    p.pose = null; p.poseT = 0;
    p.tackleReady = 0; p.releaseAt = 0; p.noCatchUntil = 0;
  }
  resetForKickoff(state, 'home');
  setControlled(state, state.players.find((p) => p.team === 'home' && p.role === 'MF'));
}
