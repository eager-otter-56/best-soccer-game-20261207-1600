// Player ratings: the per-player match record and the full-time
// ratings computed from it. The record is filed by the game's own
// events as they happen — ball.js files a man's pass attempts, his
// shots and his tackles, ai.js files a keeper's saves, match.js files
// his goals and assists — and computeRatings below is a pure function
// of that record plus the final score: no figure on the full-time
// screen is authored, in live play or in the staged still (shots.js
// stages a record in this same shape and the same function reads it).
// The formula is the broadcast one: a role base, goals with a bonus
// for finishing hard chances rather than tap-ins, the quality of the
// chances a man created for himself, assists and key passes, a
// passing term measured against a 62% par, tackles, and for keepers
// the goals their saves actually prevented. Stamina is never a
// penalty — this game rewards pressing, so a man who spent his legs
// is tagged "+engine" instead of taxed.
import { STAMINA_MAX, playerName } from './config.js';

const BASE = { GK: 6.4, DF: 6.3, MF: 6.5, FW: 6.4 };

export function emptyRecord() {
  return {
    goals: 0, goalsXg: 0, // goals, and the summed xG of the shots that scored
    assists: 0, keyPasses: 0, // a key pass: his pass was shot from (ball.js)
    shots: 0, xg: 0, // shots taken, and their summed xG
    passAtt: 0, passOk: 0, tackles: 0,
    saves: 0, xgFaced: 0, // keeper only: saves, and the xG of the shots he stopped or conceded
  };
}

// The record for one player, created on first use. Writers (ball.js,
// ai.js, match.js) file through this; readers use readRecord so a
// frame that only displays never mutates the book.
export function pstatOf(state, player) {
  if (!state.pstats) state.pstats = {};
  return state.pstats[player.id] || (state.pstats[player.id] = emptyRecord());
}

function readRecord(state, player) {
  return (state.pstats && state.pstats[player.id]) || emptyRecord();
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function ratePlayer(state, p) {
  const r = readRecord(state, p);
  const conceded = p.team === 'home' ? state.scoreAway : state.scoreHome;
  let v = BASE[p.role] || 6.4;
  v += 1.0 * r.goals + 0.4 * (r.goals - r.goalsXg); // finishing: hard chances pay more
  v += 0.5 * r.xg; // the quality of every chance he took
  v += 0.7 * r.assists;
  v += 0.2 * Math.min(r.keyPasses, 6);
  v += clamp(0.025 * (r.passOk - 0.62 * r.passAtt), -0.35, 0.45);
  v += Math.min(0.25 * r.tackles, 1.0);
  if (p.role === 'DF') v -= 0.15 * conceded;
  if (p.role === 'GK') {
    v += 0.45 * r.saves + 0.35 * Math.max(0, r.xgFaced - conceded) - 0.20 * conceded;
  }
  return Math.round(clamp(v, 5.2, 9.8) * 10) / 10;
}

// The short line under a name: what the man actually did, in the
// game's own counts — "2G 1A · 1.12xG", a keeper's "5 SV".
function microLine(p, r) {
  const parts = [];
  if (r.goals > 0) parts.push(`${r.goals}G`);
  if (r.assists > 0) parts.push(`${r.assists}A`);
  if (p.role === 'GK' && r.saves > 0) parts.push(`${r.saves} SV`);
  if (r.shots > 0) parts.push(`${r.xg.toFixed(2)}xG`);
  if (p.role !== 'GK' && r.tackles > 0 && (p.role === 'DF' || parts.length === 0)) {
    parts.push(`${r.tackles} TW`);
  }
  return parts.length ? parts.join(' · ') : '—';
}

// The player of the match's citation: the evidence for the big
// number, in one line — "2G · 5S · 1.12 xG · 4/6 passes".
function citationLine(r) {
  const parts = [];
  if (r.goals > 0) parts.push(`${r.goals}G`);
  if (r.shots > 0) parts.push(`${r.shots}S`);
  if (r.shots > 0) parts.push(`${r.xg.toFixed(2)} xG`);
  if (r.saves > 0) parts.push(`${r.saves} SV`);
  if (r.passAtt > 0) parts.push(`${r.passOk}/${r.passAtt} passes`);
  return parts.join(' · ');
}

function rowFor(state, p, rating) {
  const r = readRecord(state, p);
  return {
    player: p,
    rating,
    ratingText: rating.toFixed(1),
    name: `No.${p.num} ${playerName(p)}`,
    micro: microLine(p, r),
    tag: p.role,
    engine: p.stamina >= STAMINA_MAX * 0.3,
    goals: r.goals, xg: r.xg, assists: r.assists,
  };
}

// The full-time figures, computed from the match record: both teams'
// rows best-first (ties on the shirt number, so the order never
// depends on iteration luck), the player of the match (ties broken
// goals, then chance quality, then assists), and each side's team
// xG — the sum of its men's per-shot figures, the same numbers the
// goal tickers quoted all match.
export function computeRatings(state) {
  const rows = { home: [], away: [] };
  let xgHome = 0, xgAway = 0;
  for (const p of state.players) {
    const row = rowFor(state, p, ratePlayer(state, p));
    rows[p.team].push(row);
    if (p.team === 'home') xgHome += row.xg; else xgAway += row.xg;
  }
  const byRank = (a, b) => (b.rating - a.rating) || (a.player.num - b.player.num);
  rows.home.sort(byRank);
  rows.away.sort(byRank);
  let potm = null;
  for (const row of [...rows.home, ...rows.away]) {
    if (!potm ||
        row.rating > potm.rating ||
        (row.rating === potm.rating && row.goals > potm.goals) ||
        (row.rating === potm.rating && row.goals === potm.goals && row.xg > potm.xg) ||
        (row.rating === potm.rating && row.goals === potm.goals && row.xg === potm.xg &&
          row.assists > potm.assists)) {
      potm = row;
    }
  }
  if (potm) {
    potm.potm = true;
    potm.cite = citationLine(readRecord(state, potm.player));
  }
  return {
    home: rows.home, away: rows.away, potm,
    xgHome, xgAway,
    xgHomeText: xgHome.toFixed(2), xgAwayText: xgAway.toFixed(2),
  };
}

// How a rating reads at a glance: gold for a starring night, plain
// white for a good one, dim for a quiet one. Both renderers colour
// their rows by this one scale.
export function ratingColor(rating) {
  if (rating >= 8.2) return '#ffd60a';
  if (rating >= 7.0) return '#ffffff';
  if (rating >= 6.4) return '#cfe0f5';
  return '#7e93b5';
}

// The same scale for the white full-time panel (theme.js): gold
// darkened until it reads on paper, a good night in ink, a quiet
// one in the panel's greys. The thresholds never move — only the
// ink does — so the two panels rank a night identically.
export function ratingColorLight(rating) {
  if (rating >= 8.2) return '#b8860b';
  if (rating >= 7.0) return '#101f3c';
  if (rating >= 6.4) return '#43536e';
  return '#93a1b5';
}
