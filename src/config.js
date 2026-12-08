// Pocket Pitch: 3-Minute Cup — pitch dimensions, match rules and team definitions.
// Every number the rest of the game shares lives here so a balance tweak is one edit.
export const VIEW_W = 1280;
export const VIEW_H = 800;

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
export const PITCH = { x: 30, y: 30, w: 1220, h: 740 };
export const GOAL_W = 150; // goal-mouth height along the goal line
export const GOAL_DEPTH = 30;
export const GOAL_Y0 = PITCH.y + PITCH.h / 2 - GOAL_W / 2;
export const GOAL_Y1 = PITCH.y + PITCH.h / 2 + GOAL_W / 2;
export const GOAL_CY = PITCH.y + PITCH.h / 2;

export const MATCH_SECONDS = 180; // one 3-minute half, no halves
export const LAST_MINUTE_WARN = 60; // clock turns red and blinks under 60s left

export const BALL_R = 9;
export const PLAYER_R = 16;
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
  home: { 1: 'TAKU', 2: 'REN', 3: 'SHO', 4: 'DAI', 5: 'KAI', 6: 'REO', 7: 'RYO' },
  away: { 1: 'JUN', 2: 'SORA', 3: 'RUI', 4: 'SOL', 5: 'KEI', 6: 'NOA', 7: 'DAN' },
};
export function playerName(p) { return PLAYER_NAMES[p.team][p.num] || ''; }

// 3-2-1 formation spots, as fractions of the pitch (x measured from the team's
// own goal, so the same table serves both teams by mirroring). The three
// defenders share a line — the central one a step deeper — the two
// midfielders are the pivots between them and the forward. How these
// anchors turn into a moving team shape — the slide, the push-up, the
// drop — is tactics.js's job, not this table's.
export const FORMATION = [
  { role: 'GK', num: 1, fx: 0.045, fy: 0.50, speed: 215 },
  { role: 'DF', num: 2, fx: 0.24, fy: 0.22, speed: 228 },
  { role: 'DF', num: 3, fx: 0.21, fy: 0.50, speed: 220 },
  { role: 'DF', num: 4, fx: 0.24, fy: 0.78, speed: 228 },
  { role: 'MF', num: 5, fx: 0.48, fy: 0.34, speed: 240 },
  { role: 'MF', num: 6, fx: 0.48, fy: 0.66, speed: 240 },
  { role: 'FW', num: 7, fx: 0.72, fy: 0.50, speed: 255 },
];

export const STAMINA_MAX = 100;
export const SPRINT_DRAIN = 30; // per second while sprinting
export const SPRINT_REGEN = 15; // per second while not sprinting
export const SPRINT_MULT = 1.38;
export const EXHAUSTED_MULT = 0.82; // speed when stamina is empty

export const SWITCH_LOCK = 0.8; // seconds the auto-switch stays put (anti-flicker)
export const TACKLE_RANGE = 30;
export const TACKLE_COOLDOWN = 0.9;
export const PASS_SPEED = 560;
export const SHOT_SPEED = 820;
export const SHOT_RANGE = 300; // CPU shoots inside this distance to goal

// Deterministic crowd: a tiny hash so the stands look the same every run.
export function crowdHash(i) {
  let h = (i * 2654435761) >>> 0;
  h ^= h >>> 13; h = (h * 1274126177) >>> 0; h ^= h >>> 16;
  return (h % 1000) / 1000;
}
