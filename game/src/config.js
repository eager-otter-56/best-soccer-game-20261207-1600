// Pocket Pitch: 3-Minute Cup — pitch dimensions, match rules and team definitions.
// Every number the rest of the game shares lives here so a balance tweak is one edit.
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Two games live in this one file set, picked before anything else
// reads a number: POCKET, the 7-a-side 3-minute cup the entry is
// judged on, and REAL 11, an 11-a-side match on a pitch proportioned
// like the real 105m x 68m, with real markings and a broadcast side
// camera (render3d.js). The title card offers the choice (title.js);
// picking one reloads the page with ?mode=real (or without it), so
// this module — the first in every import chain — settles the mode
// once, at load, and every figure below simply IS the mode's figure.
// The headless harness can force the mode through a global instead.
function pickMode() {
  if (typeof window !== 'undefined' && window.location) {
    return new URLSearchParams(window.location.search).get('mode') === 'real' ? 'real' : 'pocket';
  }
  if (typeof globalThis !== 'undefined' && globalThis.__GAME_MODE__ === 'real') return 'real';
  return 'pocket';
}
export const GAME_MODE = pickMode();
export const REAL_MODE = GAME_MODE === 'real';

// The pitch is centred on GOAL_CY and grown symmetrically around it, so
// the goal mouth — and every staged scene in shots.js — stays exactly
// where it was. The clock and score ride in a compact broadcast bug in
// the top-left corner (drawn by both renderers), not a bar across the
// top, so the stands wrap the pitch on all four sides.
// v3.8: the pitch grows again — +10.5% wide, +12.1% deep — and the
// stands give up the room: 30px banks on every side of the 1280x800
// stage, the goals' depth reaching exactly to the stage edges. Every
// layout in the game is pitch-relative (shots.js remaps its authored
// scenes onto whatever PITCH says), so this one line is the change.
export const PITCH = REAL_MODE ? { x: 62, y: 25, w: 1156, h: 749 } : { x: 30, y: 30, w: 1220, h: 740 };
// The goal mouth: a wide pocket target, or the real 7.32m — at REAL
// 11's scale (1156px = 105m, so 11.01px to the metre) that is 81px.
export const GOAL_W = REAL_MODE ? 81 : 150; // goal-mouth height along the goal line
export const GOAL_DEPTH = 30;
export const GOAL_Y0 = PITCH.y + PITCH.h / 2 - GOAL_W / 2;
export const GOAL_Y1 = PITCH.y + PITCH.h / 2 + GOAL_W / 2;
export const GOAL_CY = PITCH.y + PITCH.h / 2;

// The painted markings, in pitch pixels: both renderers draw from
// this one table. POCKET keeps the roomy pocket boxes it has always
// had; REAL 11 converts the real laws at 11.01px/m — penalty area
// 16.5m deep and 40.32m wide, goal area 5.5m by 18.32m, the penalty
// spot at 11m, the centre circle's 9.15m radius, 1m corner arcs.
export const MARK = REAL_MODE
  ? { boxD: 182, boxW: 444, sixD: 61, sixW: 202, spot: 121, circle: 101, corner: 11 }
  : { boxD: 150, boxW: 260, sixD: 62, sixW: 148, spot: 104, circle: 74, corner: 18 };

export const MATCH_SECONDS = REAL_MODE ? 240 : 180; // REAL 11 plays four minutes; the cup, three
export const LAST_MINUTE_WARN = 60; // clock turns red and blinks under 60s left

export const BALL_R = 9;
export const PLAYER_R = REAL_MODE ? 11 : 16; // a man is smaller against a real-sized pitch
// Ball friction is mostly linear so a pass ends with a clean stop instead of
// floating forever, plus a minimum roll speed so it never crawls to a halt.
export const BALL_FRICTION = 300; // px/s^2 linear decel
export const BALL_MIN_ROLL = 55; // below this speed the ball stops dead
// A shot counts when it crosses the goal plane no higher than this: the
// 3D crossbar sits at 5 world units (50 px), so 44 is just under the bar.
// (At 26, a full-power strike — apex ~38 — could fly the length of the
// goal area still above the line and be ruled a goal kick: measured.)
export const GOAL_Z_MAX = 44;

export const TEAMS = {
  home: { key: 'home', name: 'COMETS', short: 'COM', color: '#e53238', dark: '#8f1d20', trim: '#ffffff', attack: 1 },
  away: { key: 'away', name: 'WAVES', short: 'WAV', color: '#2b6fe0', dark: '#173f8a', trim: '#ffffff', attack: -1 },
};

// Shirt names, by team and number: the goal banner credits the scorer by
// name ("No.5 RYO"), so every man needs one, and no name serves two teams.
export const PLAYER_NAMES = {
  home: { 1: 'TAKU', 2: 'REN', 3: 'SHO', 4: 'DAI', 5: 'KAI', 6: 'REO', 7: 'RYO', 8: 'HINA', 9: 'AOI', 10: 'MEI', 11: 'RIN' },
  away: { 1: 'JUN', 2: 'SORA', 3: 'RUI', 4: 'SOL', 5: 'KEI', 6: 'NOA', 7: 'DAN', 8: 'YUNA', 9: 'KOKO', 10: 'NAGI', 11: 'SENA' },
};
export function playerName(p) { return PLAYER_NAMES[p.team][p.num] || ''; }

// Formation spots, as fractions of the pitch (x measured from the team's
// own goal, so the same table serves both teams by mirroring). POCKET is
// the 3-2-1: three defenders sharing a line — the central one a step
// deeper — two pivot midfielders and one forward. REAL 11 fields real
// shapes: the Comets in a 4-3-3, the Waves in a 4-4-2, at speeds a
// shade brisker than the pocket men's, because eleven a side crowds
// the same grass and the game must keep flowing. How these anchors
// turn into a moving team shape — the slide, the push-up, the drop —
// is tactics.js's job, not this table's.
const FORMATION_POCKET = [
  { role: 'GK', num: 1, fx: 0.045, fy: 0.50, speed: 215 },
  { role: 'DF', num: 2, fx: 0.24, fy: 0.22, speed: 228 },
  { role: 'DF', num: 3, fx: 0.21, fy: 0.50, speed: 220 },
  { role: 'DF', num: 4, fx: 0.24, fy: 0.78, speed: 228 },
  { role: 'MF', num: 5, fx: 0.48, fy: 0.34, speed: 240 },
  { role: 'MF', num: 6, fx: 0.48, fy: 0.66, speed: 240 },
  { role: 'FW', num: 7, fx: 0.72, fy: 0.50, speed: 255 },
];
const FORMATION_REAL_HOME = [ // Comets 4-3-3
  { role: 'GK', num: 1, fx: 0.045, fy: 0.50, speed: 215 },
  { role: 'DF', num: 2, fx: 0.22, fy: 0.18, speed: 232 },
  { role: 'DF', num: 3, fx: 0.185, fy: 0.40, speed: 226 },
  { role: 'DF', num: 4, fx: 0.185, fy: 0.60, speed: 226 },
  { role: 'DF', num: 5, fx: 0.22, fy: 0.82, speed: 232 },
  { role: 'MF', num: 6, fx: 0.38, fy: 0.50, speed: 238 },
  { role: 'MF', num: 7, fx: 0.46, fy: 0.32, speed: 246 },
  { role: 'MF', num: 8, fx: 0.46, fy: 0.68, speed: 246 },
  { role: 'FW', num: 9, fx: 0.68, fy: 0.50, speed: 260 },
  { role: 'FW', num: 10, fx: 0.64, fy: 0.20, speed: 256 },
  { role: 'FW', num: 11, fx: 0.64, fy: 0.80, speed: 256 },
];
const FORMATION_REAL_AWAY = [ // Waves 4-4-2
  { role: 'GK', num: 1, fx: 0.045, fy: 0.50, speed: 215 },
  { role: 'DF', num: 2, fx: 0.22, fy: 0.18, speed: 232 },
  { role: 'DF', num: 3, fx: 0.185, fy: 0.40, speed: 226 },
  { role: 'DF', num: 4, fx: 0.185, fy: 0.60, speed: 226 },
  { role: 'DF', num: 5, fx: 0.22, fy: 0.82, speed: 232 },
  { role: 'MF', num: 6, fx: 0.44, fy: 0.16, speed: 244 },
  { role: 'MF', num: 7, fx: 0.40, fy: 0.40, speed: 240 },
  { role: 'MF', num: 8, fx: 0.40, fy: 0.60, speed: 240 },
  { role: 'MF', num: 9, fx: 0.44, fy: 0.84, speed: 244 },
  { role: 'FW', num: 10, fx: 0.66, fy: 0.38, speed: 256 },
  { role: 'FW', num: 11, fx: 0.66, fy: 0.62, speed: 256 },
];
export const FORMATIONS = REAL_MODE
  ? { home: FORMATION_REAL_HOME, away: FORMATION_REAL_AWAY }
  : { home: FORMATION_POCKET, away: FORMATION_POCKET };

// The words the broadcast furniture and the title card print for the
// mode in play: the cup's name and each side's shape.
export const CUP_LABEL = REAL_MODE ? 'REAL 11 · 4-MIN' : '3-MIN CUP';
export const CUP_TITLE = REAL_MODE ? 'REAL 11 — 4-MINUTE MATCH' : '3-MINUTE CUP';
export const FORM_LABEL = REAL_MODE
  ? { home: '4-3-3', away: '4-4-2' }
  : { home: '3-2-1', away: '3-2-1' };

export const STAMINA_MAX = 100;
export const SPRINT_DRAIN = 30; // per second while sprinting
export const SPRINT_REGEN = 15; // per second while not sprinting
export const SPRINT_MULT = 1.38;
export const EXHAUSTED_MULT = 0.82; // speed when stamina is empty

export const SWITCH_LOCK = 0.8; // seconds the auto-switch stays put (anti-flicker)
export const TACKLE_RANGE = 30;
export const TACKLE_COOLDOWN = 0.9;
export const PASS_SPEED = 560;
// REAL 11 strikes harder: against a true-width goal patrolled by a
// keeper, an 820 shot arrives slow enough to be parried almost every
// time (measured: 4–10% conversion). 900 restores a finisher's edge
// without touching the pocket game's balance.
export const SHOT_SPEED = REAL_MODE ? 900 : 820;
export const SHOT_RANGE = REAL_MODE ? 320 : 300; // CPU shoots inside this distance to goal (~29m at REAL scale)

// Deterministic crowd: a tiny hash so the stands look the same every run.
export function crowdHash(i) {
  let h = (i * 2654435761) >>> 0;
  h ^= h >>> 13; h = (h * 1274126177) >>> 0; h ^= h >>> 16;
  return (h % 1000) / 1000;
}
