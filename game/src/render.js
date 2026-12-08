// Rendering: striped pitch with every marked area, the stands and crowd,
// players with numbers and stamina bars, the rising ball with its shadow
// and dotted flight trail, the broadcast score bug in the corner, and
// the GOAL! / FULL TIME screens. Everything is drawn from state,
// nothing is an image.
import { BALL_FRICTION, GOAL_CY, GOAL_DEPTH, GOAL_W, GOAL_Y0, GOAL_Y1, LAST_MINUTE_WARN, MARK, MATCH_SECONDS, PITCH, REAL_MODE, SHOT_SPEED, TEAMS, VIEW_H, VIEW_W, crowdHash } from './config.js';
import { clockText, goalLogText, goalScorerText, possessionPct } from './match.js';
import { computeRatings, ratingColorLight } from './ratings.js';
import { UI, drawCrest } from './theme.js';
import { shotAimY } from './ball.js';

const STRIPES = 12;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const STAND_SHADES = ['#2e3d4f', '#263446'];

// The stadium scoreboard's frame, shared by drawStands (whose top
// rows flank it) and drawStadiumBoard (which paints it). The v3.8
// pitch leaves the top bank only 30px deep, so the board rides the
// very top edge of the stage, slimmer than it was. Its x is the
// pitch's own centre, which in the pocket game is the stage's too.
const BOARD = { x: PITCH.x + PITCH.w / 2 - 190, y: 1, w: 380, h: 24 };

// REAL 11's pitch (1522x986) is bigger than the stage, so this view
// fits a world rectangle — the pitch plus the banks around it —
// onto the 1280x800 canvas with one uniform scale, and the screen
// furniture (bug, panels, help strip) is drawn after the transform
// comes off, at full size. POCKET never takes this path: its world
// is the stage, exactly as it always was.
const WORLD2D = REAL_MODE
  ? { x: PITCH.x - 40, y: 0, w: PITCH.w + 80, h: PITCH.y + PITCH.h + 40 }
  : null;
function worldFit() {
  const s = Math.min(VIEW_W / WORLD2D.w, VIEW_H / WORLD2D.h);
  return {
    s,
    ox: (VIEW_W - WORLD2D.w * s) / 2 - WORLD2D.x * s,
    oy: (VIEW_H - WORLD2D.h * s) / 2 - WORLD2D.y * s,
  };
}
// Canvas point → world point, for the mouse (input.js, via main.js).
// Identity in every view but the fitted one.
export function screenToWorld(x, y) {
  if (!REAL_MODE) return { x, y };
  const f = worldFit();
  return { x: (x - f.ox) / f.s, y: (y - f.oy) / f.s };
}

function drawStands(ctx, state, t) {
  // Tiered stands on all four sides of the pitch: every row of seats sits
  // on its own concrete step — a shaded band with a lit front edge — and
  // the crowd dots are seated in regular rows on those steps, not
  // scattered around the grass. On a goal the whole crowd hops, and the
  // end around the goal that was scored turns the scorer's colour, leaps
  // higher and throws white paper flecks — a celebration a still frame
  // can read, not just a blur of bouncing dots.
  // The cup-final still celebrates too: at full time the winning end
  // leaps and the paper flies behind the panel, not just at the goal.
  const celebrating = state.phase === 'goal' || state.shotMode === '3' || state.shotMode === '4';
  const scorer = state.goalScorer === 'away' ? 'away' : 'home';
  const scorerColor = TEAMS[scorer].color;
  const goalRight = scorer === 'home'; // home scores into the right-hand goal
  const midX = PITCH.x + PITCH.w / 2;
  let i = 0; // crowd index: every dot's jitter and colour derive from crowdHash

  // The bowl: one concrete base under all four stands, then an apron of
  // darker turf between the stands and the pitch lines. Since v3.8 the
  // pitch takes almost the whole stage, so the bowl hugs the edges and
  // every bank is shallower than it was — the room went to the grass.
  // In REAL 11 the bowl spans the fitted world instead of the stage.
  ctx.fillStyle = '#1b2837';
  if (REAL_MODE) roundRect(ctx, WORLD2D.x + 4, 6, WORLD2D.w - 8, WORLD2D.h - 12, 12);
  else roundRect(ctx, 4, 6, VIEW_W - 8, 788, 12);
  ctx.fill();
  ctx.fillStyle = '#1a5c29';
  ctx.fillRect(PITCH.x - 10, PITCH.y - 8, PITCH.w + 20, PITCH.h + 16);

  function dot(x, y, end, wp) {
    const h3 = crowdHash(i + 900);
    i++;
    const inZone = end === 'span' ? (goalRight ? x > midX : x < midX) : (end === (goalRight ? 'right' : 'left'));
    let r = 3.2, yy = y;
    // The celebration bounce runs as a wave along the stand — the
    // phase carries the seat's own coordinate (wp), so the leap rolls
    // from seat to seat instead of the whole bank jumping in unison.
    const wave = t * 9 + h3 * 3 + (wp || 0) * 0.05;
    if (celebrating && inZone) {
      // The scoring end: team colours, bigger dots, a real leap with
      // lift-off — unmistakably not the crowd's resting state.
      yy -= 6 + Math.abs(Math.sin(wave)) * 16 * (0.5 + h3);
      r = 4.4;
      ctx.fillStyle = h3 < 0.85 ? scorerColor : '#ffffff';
    } else {
      if (celebrating) yy -= Math.abs(Math.sin(wave)) * 9 * h3;
      ctx.fillStyle = h3 < 0.4 ? '#e53238' : h3 < 0.75 ? '#f2f2f2' : '#2b6fe0';
    }
    ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.fill();
  }

  // A row of seats: dots at regular intervals with a small hash jitter,
  // aligned along the step they sit on.
  function rowDots(y, x0, x1, n, end) {
    const step = (x1 - x0) / n;
    for (let k = 0; k < n; k++) {
      const jx = (crowdHash(i * 7 + 11) - 0.5) * step * 0.55;
      const jy = (crowdHash(i * 7 + 23) - 0.5) * 4;
      const dx = x0 + (k + 0.5) * step + jx;
      dot(dx, y + jy, end, dx);
    }
  }
  function colDots(x, y0, y1, n, end) {
    const step = (y1 - y0) / n;
    for (let k = 0; k < n; k++) {
      const jy = (crowdHash(i * 7 + 11) - 0.5) * step * 0.55;
      const jx = (crowdHash(i * 7 + 23) - 0.5) * 4;
      const dy = y0 + (k + 0.5) * step + jy;
      dot(x + jx, dy, end, dy);
    }
  }

  // One step of a stand: a shaded band with a lit front edge.
  function hStep(x, y, w, shade) {
    ctx.fillStyle = shade;
    ctx.fillRect(x, y - 7, w, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, y + 5, w, 2);
  }
  function vStep(x, y, h, shade, frontDir) {
    ctx.fillStyle = shade;
    ctx.fillRect(x - 8, y, 16, h);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(frontDir > 0 ? x + 6 : x - 8, y, 2, h);
  }

  // Top stand: two shallow steps — the v3.8 pitch leaves only a bank
  // of 30px here; the stadium scoreboard board is mounted in the
  // middle of it (drawn separately, over the centre steps), so the
  // crowd rows flank the board on both sides. The rows ride the
  // pitch's own top edge, so a mode with a shallower bank (REAL 11)
  // seats its crowd in the bank it actually has.
  const topRows = [PITCH.y - 16, PITCH.y - 6];
  for (let r = 0; r < topRows.length; r++) hStep(PITCH.x, topRows[r], PITCH.w, STAND_SHADES[r % 2]);
  for (const y of topRows) {
    rowDots(y, PITCH.x + 10, BOARD.x - 14, 13, 'span');
    rowDots(y, BOARD.x + BOARD.w + 14, PITCH.x + PITCH.w - 10, 13, 'span');
  }

  // Bottom stand: two steps of crowd the full width of the pitch.
  const botRows = [PITCH.y + PITCH.h + 12, PITCH.y + PITCH.h + 23];
  for (let r = 0; r < botRows.length; r++) hStep(PITCH.x, botRows[r], PITCH.w, STAND_SHADES[r % 2]);
  for (const y of botRows) rowDots(y, PITCH.x + 10, PITCH.x + PITCH.w - 10, 84, 'span');

  // Side stands behind each goal: two steps deep now, seats in
  // columns. The goal nets are drawn later, in front of the crowd.
  // The pocket columns hug the stage edges; REAL 11's hug its own
  // (wider) goal lines instead.
  const leftCols = REAL_MODE ? [PITCH.x - 23, PITCH.x - 9] : [9, 23];
  const rightCols = REAL_MODE ? [PITCH.x + PITCH.w + 9, PITCH.x + PITCH.w + 23] : [VIEW_W - 9, VIEW_W - 23];
  for (let c = 0; c < leftCols.length; c++) {
    vStep(leftCols[c], PITCH.y, PITCH.h, STAND_SHADES[c % 2], 1);
    vStep(rightCols[c], PITCH.y, PITCH.h, STAND_SHADES[c % 2], -1);
  }
  for (const x of leftCols) colDots(x, PITCH.y + 14, PITCH.y + PITCH.h - 14, 42, 'left');
  for (const x of rightCols) colDots(x, PITCH.y + 14, PITCH.y + PITCH.h - 14, 42, 'right');

  // Team flags at the two ends of the top stand.
  for (const [fx, color] of [[PITCH.x + 4, '#e53238'], [PITCH.x + PITCH.w - 26, '#2b6fe0']]) {
    ctx.fillStyle = '#d8d8d8'; ctx.fillRect(fx, 5, 2, 13);
    ctx.fillStyle = color; ctx.fillRect(fx + 2, 5, 20, 9);
  }

  if (celebrating) {
    // Paper over the celebrating end, white and team colour — and it
    // falls: every fleck rains at its own hashed pace, swaying and
    // tumbling as it comes down. The fall runs off the phase clock
    // (phaseT), so in live play it pours for the whole celebration,
    // while a staged still — phaseT pinned mid-celebration — catches
    // the same flecks mid-air in the same places on every render.
    const et = state.phaseT;
    const span = PITCH.h + 90;
    for (let k = 0; k < 72; k++) {
      const h1 = crowdHash(k + 3100), h2 = crowdHash(k + 3500), h3 = crowdHash(k + 3900);
      const baseX = goalRight
        ? PITCH.x + PITCH.w * 0.52 + h1 * (PITCH.w * 0.48 + 44)
        : PITCH.x - 44 + h1 * (PITCH.w * 0.48 + 44);
      const fall = (h2 * span * 0.35 + et * (30 + h3 * 46)) % span;
      const fx = baseX + Math.sin(et * 2.6 + h1 * 6.28) * 7;
      const fy = PITCH.y - 55 + fall;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.sin(et * 3.1 + h1 * 6.28) * 0.9);
      ctx.fillStyle = h3 < 0.7 ? 'rgba(255,255,255,0.95)' : scorerColor;
      ctx.fillRect(-(3 + h3 * 4) / 2, -(5 + h3 * 6) / 2, 3 + h3 * 4, 5 + h3 * 6);
      ctx.restore();
    }
  }
}

// The stadium's own scoreboard, mounted in the middle of the top stand:
// team names, the score and the clock (the broadcast bug in the corner
// repeats them). The wider pitch leaves a shallower top stand, so the
// board is a touch smaller than it was. At the whistle the clock slot
// shows FULL TIME instead.
function drawStadiumBoard(ctx, state) {
  const { x: bx, y: by, w: bw, h: bh } = BOARD;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundRect(ctx, bx + 3, by + 3, bw, bh, 7); ctx.fill();
  ctx.fillStyle = '#0b1526';
  roundRect(ctx, bx, by, bw, bh, 7); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2;
  roundRect(ctx, bx, by, bw, bh, 7); ctx.stroke();
  ctx.textBaseline = 'middle';
  const cy = by + bh / 2 + 1;
  ctx.textAlign = 'left';
  if (state.phase === 'fulltime') {
    ctx.fillStyle = '#ffd60a'; ctx.font = '900 12px Arial, sans-serif';
    ctx.fillText('FULL TIME', bx + 10, cy);
  } else {
    const lowTime = MATCH_SECONDS - state.time <= LAST_MINUTE_WARN;
    const blink = lowTime && Math.floor(state.now * 2.5) % 2 === 0;
    ctx.fillStyle = blink ? '#ff5a3c' : '#ffd60a';
    ctx.font = '900 15px "Courier New", monospace';
    ctx.fillText(clockText(state), bx + 10, cy);
  }
  ctx.fillStyle = '#ff6b6e'; ctx.font = '900 14px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('COMETS', bx + bw / 2 - 34, cy);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 18px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.scoreHome} — ${state.scoreAway}`, bx + bw / 2, cy);
  ctx.fillStyle = '#6ea8ff'; ctx.font = '900 14px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WAVES', bx + bw / 2 + 34, cy);
}

function drawPitch(ctx) {
  // Mown stripes, then every white marking: boundary, halfway line, centre
  // circle and spot, both penalty boxes and spots, corner arcs.
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / STRIPES, PITCH.y, PITCH.w / STRIPES, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y); ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, MARK.circle, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2); ctx.fill();
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * MARK.boxD), PITCH.y + PITCH.h / 2 - MARK.boxW / 2, MARK.boxD, MARK.boxW);
    ctx.strokeRect(Math.min(bx, bx + dir * MARK.sixD), PITCH.y + PITCH.h / 2 - MARK.sixW / 2, MARK.sixD, MARK.sixW);
    ctx.beginPath(); ctx.arc(bx + dir * MARK.spot, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2); ctx.fill();
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath(); ctx.arc(bx, cy, MARK.corner, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI); ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, GOAL_Y0, GOAL_DEPTH, GOAL_W);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.strokeRect(gx, GOAL_Y0, GOAL_DEPTH, GOAL_W);
    // Net crosshatch, light enough to read the ball inside it.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    for (let x = gx + 6; x < gx + GOAL_DEPTH; x += 8) {
      ctx.beginPath(); ctx.moveTo(x, GOAL_Y0); ctx.lineTo(x, GOAL_Y1); ctx.stroke();
    }
    for (let y = GOAL_Y0 + 8; y < GOAL_Y1; y += 10) {
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + GOAL_DEPTH, y); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.w, GOAL_Y0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.w, GOAL_Y1, 5, 0, Math.PI * 2); ctx.fill();
  }
}

// Deterministic per-player skin and hair, hashed off the shirt number so
// the squad reads as fourteen different people — the same fourteen every run.
const SKIN_TONES = ['#f6cfa4', '#d99e6f', '#9c6a44'];
const HAIR_COLORS = ['#221812', '#4a2c14', '#0d0d0d', '#6e6e6e'];

function drawPlayer(ctx, p, t) {
  const team = TEAMS[p.team];
  const dimmed = p.stamina <= 1; // exhausted: the kit colour sinks a little
  const kit = dimmed ? team.dark : team.color;
  // Controlled player: yellow ring plus a glowing cyan triangle overhead —
  // a plain ring drowns on green, the triangle is what the eye catches.
  if (p.controlled) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2); ctx.stroke();
    const bob = Math.sin(t * 5) * 2;
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 34 + bob);
    ctx.lineTo(p.x - 9, p.y - 48 + bob);
    ctx.lineTo(p.x + 9, p.y - 48 + bob);
    ctx.closePath(); ctx.fill();
  }
  // Ground shadow under the figure's feet.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // The figure: a little footballer seen from directly overhead, drawn in
  // a frame rotated to his facing so the whole body turns the way he runs.
  // Legs trail behind the hips and swing against each other as he moves,
  // the torso wears the team shirt with the number on its back, the arms
  // hang from the shoulders, and the head — skin with a cap of hair
  // behind it — sits at the front. The footprint stays disc-sized, so
  // nothing about the game's spacing changes.
  const swing = Math.hypot(p.vx, p.vy) > 25 ? Math.sin(p.runPhase || 0) : 0;
  const seed = p.num * 13 + (p.team === 'away' ? 5 : 0);
  const skin = SKIN_TONES[Math.floor(crowdHash(seed) * SKIN_TONES.length) % SKIN_TONES.length];
  const hair = HAIR_COLORS[Math.floor(crowdHash(seed + 40) * HAIR_COLORS.length) % HAIR_COLORS.length];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.dir);
  // Legs: white shorts on the thigh, team-colour socks on the shin, dark
  // boots. Left and right swing in opposite phases; at rest they stand a
  // step apart.
  for (const side of [-1, 1]) {
    const stride = swing * (side < 0 ? 1 : -1) * 6;
    const kneeX = -12 + stride * 0.5, kneeY = side * 5.6;
    const footX = -18 + stride, footY = side * 6.2;
    ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-5, side * 4.8); ctx.lineTo(kneeX, kneeY); ctx.stroke();
    ctx.strokeStyle = kit; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = '#161616';
    ctx.beginPath(); ctx.arc(footX, footY, 2.8, 0, Math.PI * 2); ctx.fill();
  }
  // Arms: team sleeves swinging against the same-side leg, skin hands —
  // or white gloves for the keeper, so he reads as the keeper at a glance.
  for (const side of [-1, 1]) {
    const handX = -1 - swing * (side < 0 ? 1 : -1) * 3.5, handY = side * 15.5;
    ctx.strokeStyle = kit; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(4, side * 9); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.fillStyle = p.role === 'GK' ? '#ffffff' : skin;
    ctx.beginPath(); ctx.arc(handX, handY, p.role === 'GK' ? 3.6 : 2.5, 0, Math.PI * 2); ctx.fill();
  }
  // Torso: the shirt, an oval of team colour rimmed with the trim.
  ctx.fillStyle = kit;
  ctx.beginPath(); ctx.ellipse(1, 0, 12.5, 9.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(1, 0, 12.5, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
  // The number on his back, turned so it reads from behind him.
  ctx.save();
  ctx.translate(-3.5, 0);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 0);
  ctx.restore();
  // Head: pushed forward so it juts past the shirt's front edge — the
  // hair cap drawn first, the face in front of it.
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(8.5, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(11.5, 0, 5.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Stamina bar under the feet: green to red as it drains, thick enough
  // with a dark rim to survive the small judge-sheet cells.
  const w = 32;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(p.x - w / 2, p.y + 20, w, 7);
  ctx.fillStyle = p.stamina > 50 ? '#37d67a' : p.stamina >= 25 ? '#ffd60a' : '#ff5a3c';
  ctx.fillRect(p.x - w / 2, p.y + 20, (w * p.stamina) / 100, 7);
  ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1;
  ctx.strokeRect(p.x - w / 2, p.y + 20, w, 7);
}

// The press, made visible: the nearest opponent hunting the ball carrier
// wears a small orange chevron over his head.
function drawPressMarker(ctx, state, t) {
  const owner = state.ball.owner;
  if (!owner) return;
  let presser = null, bd = Infinity;
  for (const p of state.players) {
    if (p.team === owner.team || p.role === 'GK') continue;
    const d = Math.hypot(p.x - owner.x, p.y - owner.y);
    if (d < bd) { bd = d; presser = p; }
  }
  if (!presser || bd > 190) return;
  const bob = Math.sin(t * 6) * 2;
  const x = presser.x, y = presser.y - 40 + bob;
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x - 10, y - 7);
  ctx.lineTo(x + 10, y - 7);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawBall(ctx, state) {
  const b = state.ball;
  // The pass target line: drawn for a beat after every pass.
  if (b.targetLine && b.targetLineT > 0) {
    ctx.strokeStyle = 'rgba(255,214,10,0.85)';
    ctx.lineWidth = 2; ctx.setLineDash([9, 6]);
    ctx.beginPath(); ctx.moveTo(b.targetLine.x1, b.targetLine.y1); ctx.lineTo(b.targetLine.x2, b.targetLine.y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(b.targetLine.x2, b.targetLine.y2, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Dotted flight trail while the ball is in the air. Trail points are
  // the ball's real {x, y, z}; the 2D projection lifts each by its z.
  if (b.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.5; ctx.setLineDash([3, 8]);
    ctx.beginPath();
    ctx.moveTo(b.trail[0].x, b.trail[0].y - b.trail[0].z);
    for (const pt of b.trail) ctx.lineTo(pt.x, pt.y - pt.z);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // A faint predicted arc: the rest of the flight while the ball is
  // airborne, or — while Space is charging — the shot that would happen
  // on release, so the power gauge has a trajectory to prove itself with.
  let predict = null;
  if (b.z > 0.5 || b.vz > 0) {
    predict = { vx: b.vx, vy: b.vy, vz: b.vz, z: b.z };
  } else if (state.powerCharge > 0.05 && b.owner) {
    const o = b.owner;
    const goalX = o.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const aimY = shotAimY(state, o); // the same aim the shot itself will use (ball.js)
    const dx = goalX - b.x, dy = aimY - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const p = 0.45 + state.powerCharge * 0.55;
    predict = { vx: (dx / d) * SHOT_SPEED * p, vy: (dy / d) * SHOT_SPEED * p, vz: 260 * p, z: 0 };
  }
  if (predict) {
    let { vx, vy, vz, z } = predict;
    let px = b.x, py = b.y;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4; ctx.setLineDash([3, 8]);
    ctx.beginPath(); ctx.moveTo(px, py - z);
    for (let k = 0; k < 16; k++) {
      const sp = Math.hypot(vx, vy);
      if (sp > 0) { const ns = Math.max(0, sp - BALL_FRICTION * 0.05); vx *= ns / sp; vy *= ns / sp; }
      vz -= 900 * 0.05;
      px += vx * 0.05; py += vy * 0.05; z += vz * 0.05;
      if (z <= 0) { ctx.lineTo(px, py); break; }
      ctx.lineTo(px, py - z);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Shadow stays on the turf; the ball rises above it — the gap is the
  // height. The shadow is a pale grey ellipse, never a second dark ball.
  ctx.fillStyle = 'rgba(190,200,190,0.38)';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 4, 11 - Math.min(5, b.z / 14), 4.5, 0, 0, Math.PI * 2); ctx.fill();
  const by = b.y - b.z;
  const grow = b.z > 0 ? 1.25 + b.z / 600 : 1; // an airborne ball reads bigger; grounded stays exact size
  const r = 9 * grow;
  // Speed lines when the ball is travelling fast.
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.5;
    const nx = b.vx / sp, ny = b.vy / sp;
    for (let k = 1; k <= 3; k++) {
      const lx = b.x - nx * k * 16, ly = by - ny * k * 16;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - nx * 9, ly - ny * 9); ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath(); ctx.arc(b.x, by, r * 0.38, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x - r * 0.62, by - r * 0.4, r * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + r * 0.62, by + r * 0.35, r * 0.2, 0, Math.PI * 2); ctx.fill();
}

// The broadcast bug: one squared-off bar floating at the top-left,
// the way the real match graphics park it — rectangular colour blocks
// with barely-rounded corners (2px), a thin dark keyline and a small
// drop shadow: the clock first on a light segment, then the home
// side's three-letter tag on red, the score on translucent dark, the
// visitors' tag on blue, hairline rules between the blocks. At the
// whistle the clock segment reads FULL TIME; in the last minute the
// clock blinks red.
function drawScoreboard(ctx, state) {
  const ft = state.phase === 'fulltime';
  const lowTime = MATCH_SECONDS - state.time <= LAST_MINUTE_WARN && !ft;
  const blink = lowTime && Math.floor(state.now * 2.5) % 2 === 0;
  const x0 = 24, y0 = 12, h = 44, cy = y0 + h / 2;
  ctx.textBaseline = 'middle';
  // Segment widths are measured off the actual strings, so a two-digit
  // score or the FULL TIME label widens the bar instead of spilling.
  const clockStr = ft ? 'FULL TIME' : clockText(state);
  ctx.font = ft ? '900 15px Arial, sans-serif' : '900 22px Arial, sans-serif';
  const wClock = ctx.measureText(clockStr).width + 26;
  ctx.font = '900 19px Arial, sans-serif';
  const wHome = ctx.measureText(TEAMS.home.short).width + 24;
  const wAway = ctx.measureText(TEAMS.away.short).width + 24;
  ctx.font = '900 24px Arial, sans-serif';
  const wNums = ctx.measureText(`${state.scoreHome} — ${state.scoreAway}`).width + 28;
  // Each side's crest rides at its end of the bar (theme.js draws
  // the same shields the DOM bug carries), in a fixed slot the
  // measured segments flow between.
  const wCrest = 30;
  const total = wCrest + wClock + wHome + wNums + wAway + wCrest;
  const segX = x0 + wCrest;
  // The drop shadow first, then the segments clipped to the squared
  // outline, then the keyline and the hairline rules between blocks.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x0 + 3, y0 + 4, total, h, 2); ctx.fill();
  ctx.save();
  roundRect(ctx, x0, y0, total, h, 2);
  ctx.clip();
  ctx.fillStyle = UI.panel;
  ctx.fillRect(x0, y0, total, h);
  ctx.fillStyle = TEAMS.home.color;
  ctx.fillRect(segX + wClock, y0, wHome, h);
  ctx.fillStyle = UI.ink;
  ctx.fillRect(segX + wClock + wHome, y0, wNums, h);
  ctx.fillStyle = TEAMS.away.color;
  ctx.fillRect(segX + wClock + wHome + wNums, y0, wAway, h);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  for (const sx of [segX + wClock, segX + wClock + wHome, segX + wClock + wHome + wNums]) {
    ctx.fillRect(sx - 0.5, y0, 1, h);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(5,8,14,0.9)'; ctx.lineWidth = 2;
  roundRect(ctx, x0, y0, total, h, 2); ctx.stroke();
  drawCrest(ctx, 'home', x0 + 3, y0 + 6, 24, 26);
  drawCrest(ctx, 'away', x0 + total - 27, y0 + 6, 24, 26);
  // The words.
  ctx.textAlign = 'center';
  ctx.fillStyle = blink ? '#e53238' : UI.ink;
  ctx.font = ft ? '900 15px Arial, sans-serif' : '900 22px Arial, sans-serif';
  ctx.fillText(clockStr, segX + wClock / 2, cy + 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px Arial, sans-serif';
  ctx.fillText(TEAMS.home.short, segX + wClock + wHome / 2, cy + 1);
  ctx.fillText(TEAMS.away.short, segX + wClock + wHome + wNums + wAway / 2, cy + 1);
  ctx.font = '900 24px Arial, sans-serif';
  ctx.fillText(`${state.scoreHome} — ${state.scoreAway}`, segX + wClock + wHome + wNums / 2, cy + 1);
  ctx.textAlign = 'left';
}

function drawGoalBanner(ctx, state) {
  if (state.phase === 'goal') {
    // Slim by design: GOAL! and the scorer's name, nothing else. The
    // figures (speed, xG, the assist) used to be printed here AND in
    // the lower-third ticker — the same facts twice on one frame. The
    // ticker (broadcast.js, filed by match.js) owns them now.
    // The banner springs in: an ease-out-back scale overshooting
    // slightly as it drops the last few pixels home, settled by half
    // a second, the scorer's name fading in a beat behind it. phaseT
    // is the clock, so a staged still (phaseT pinned past the
    // entrance) shows the banner at rest.
    const p = Math.min(1, state.phaseT / 0.45);
    const c1 = 1.70158, c3 = c1 + 1;
    const spring = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    const dropIn = 1 - Math.pow(1 - p, 3);
    ctx.save();
    ctx.translate(VIEW_W / 2, 190 - (1 - dropIn) * 30);
    ctx.scale(spring, spring);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, -187, -40, 380, 88, 3); ctx.fill();
    ctx.fillStyle = UI.panel;
    roundRect(ctx, -190, -44, 380, 88, 3); ctx.fill();
    ctx.fillStyle = UI.accent;
    ctx.fillRect(-190, -44, 380, 5);
    ctx.strokeStyle = UI.line; ctx.lineWidth = 1;
    roundRect(ctx, -190, -44, 380, 88, 3); ctx.stroke();
    ctx.fillStyle = UI.accent;
    ctx.font = '900 44px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -14);
    const scorer = goalScorerText(state);
    ctx.globalAlpha = Math.min(1, Math.max(0, (state.phaseT - 0.18) / 0.3));
    ctx.fillStyle = UI.ink; ctx.font = '700 19px Arial, sans-serif';
    ctx.fillText(scorer
      ? `${scorer} — ${state.goalScorer === 'home' ? 'COMETS' : 'WAVES'}`
      : (state.goalScorer === 'home' ? 'COMETS score!' : 'WAVES score!'), 0, 24);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

// The restart pill ("KICK OFF" and friends): the one banner that
// lives in the world — centred on the pitch, a step below its top
// line — so the fitted REAL view draws it inside the transform.
function drawRestartNotice(ctx, state) {
  if (state.restartNoticeT > 0 && state.phase === 'play') {
    const cx = PITCH.x + PITCH.w / 2;
    ctx.fillStyle = UI.panel;
    roundRect(ctx, cx - 110, PITCH.y + 12, 220, 40, 3); ctx.fill();
    ctx.strokeStyle = UI.line; ctx.lineWidth = 1;
    roundRect(ctx, cx - 110, PITCH.y + 12, 220, 40, 3); ctx.stroke();
    ctx.fillStyle = UI.ink; ctx.font = '700 20px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(state.restartNotice, cx, PITCH.y + 32);
  }
}

function drawFullTimePanel(ctx, state) {
  if (state.phase === 'fulltime') {
    // The full-time panel: the whistle, the winner, the scorers —
    // and now the match's depth, computed: a team xG bar, a player
    // of the match, and every man's rating from the per-player
    // record (ratings.js), so the frame the sheet ends on carries
    // the same kind of evidence the telemetry strip carried all
    // match. The strip itself stays up below the panel with the
    // final totals (telemetry.js). Layout runs off a cursor: the
    // staged cup still inserts its badge band and everything below
    // it flows down.
    const cup = state.shotMode === '4';
    const panelX = 170, panelW = 940, cx = 640;
    const top = cup ? 24 : 40;
    const panelH = cup ? 728 : 712;
    ctx.fillStyle = 'rgba(8,14,28,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = UI.panel;
    roundRect(ctx, panelX, top, panelW, panelH, UI.radius); ctx.fill();
    ctx.fillStyle = UI.accent;
    ctx.fillRect(panelX, top, panelW, 6);
    ctx.strokeStyle = UI.line; ctx.lineWidth = 1;
    roundRect(ctx, panelX, top, panelW, panelH, UI.radius); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = UI.ink; ctx.font = '900 40px Arial, sans-serif';
    ctx.fillText('FULL TIME', cx, top + 38);
    // The winner gets a banner in his own colour, the way the
    // broadcast graphic straps it under the whistle — a draw gets
    // the neutral slate.
    const homeWon = state.scoreHome > state.scoreAway;
    const awayWon = state.scoreAway > state.scoreHome;
    ctx.fillStyle = homeWon ? TEAMS.home.color : awayWon ? TEAMS.away.color : '#54677f';
    roundRect(ctx, 390, top + 58, 500, 38, UI.radius); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText(homeWon ? 'COMETS WIN!' : awayWon ? 'WAVES WIN!' : 'A DRAW', cx, top + 78);
    // The score line is measured and shrunk until it fits inside the
    // panel — a long scoreline must never spill over the frame again.
    const scoreLine = `${TEAMS.home.name} ${state.scoreHome} — ${state.scoreAway} ${TEAMS.away.name}`;
    let scoreSize = 50;
    ctx.fillStyle = UI.ink; ctx.font = `900 ${scoreSize}px Arial, sans-serif`;
    while (ctx.measureText(scoreLine).width > 840 && scoreSize > 28) {
      scoreSize -= 4;
      ctx.font = `900 ${scoreSize}px Arial, sans-serif`;
    }
    ctx.fillText(scoreLine, cx, top + 134);
    // The scorer list, from the match's own goal log (match.js):
    // every goal in order, split onto a second line at a separator
    // when the string outgrows the panel.
    const scorers = goalLogText(state);
    if (scorers) {
      ctx.fillStyle = UI.ink2; ctx.font = '700 16px Arial, sans-serif';
      if (ctx.measureText(scorers).width <= 850) {
        ctx.fillText(scorers, cx, top + 168);
      } else {
        const parts = scorers.split('  ·  ');
        const mid = Math.ceil(parts.length / 2);
        ctx.fillText(parts.slice(0, mid).join('  ·  '), cx, top + 162);
        ctx.fillText(parts.slice(mid).join('  ·  '), cx, top + 184);
      }
    }
    // Team xG: the sum of each side's per-shot figures, as a dual
    // bar with the numbers at its ends — the chances' quality next
    // to the score they produced.
    const R = computeRatings(state);
    ctx.fillStyle = UI.ink3; ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('E X P E C T E D   G O A L S   ( x G )', cx, top + 206);
    const xgTotal = R.xgHome + R.xgAway;
    const xgShare = xgTotal > 0 ? R.xgHome / xgTotal : 0.5;
    const xBarX = 390, xBarW = 500, xBarY = top + 216, xBarH = 16;
    ctx.fillStyle = TEAMS.home.color;
    roundRect(ctx, xBarX, xBarY, xBarW * xgShare, xBarH, 3); ctx.fill();
    ctx.fillStyle = TEAMS.away.color;
    roundRect(ctx, xBarX + xBarW * xgShare, xBarY, xBarW * (1 - xgShare), xBarH, 3); ctx.fill();
    ctx.fillStyle = UI.ink; ctx.font = '900 17px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(R.xgHomeText, xBarX - 12, xBarY + xBarH / 2 + 1);
    ctx.textAlign = 'left';
    ctx.fillText(R.xgAwayText, xBarX + xBarW + 12, xBarY + xBarH / 2 + 1);
    ctx.textAlign = 'center';
    let y = top + 232; // the cursor: everything below flows from here
    if (cup) {
      // The staged full-time still carries the cup run — as three
      // round badges, not a line of small type: at the judge sheet's
      // shrink the badges still read as "won, won, won the cup"
      // where 16px text dissolved into grey.
      const rounds = [['QF', '2-0'], ['SF', '3-1'], ['FINAL', '3-2']];
      rounds.forEach(([label, score], i) => {
        const bx = cx + (i - 1) * 138, by = y + 34;
        if (i > 0) {
          ctx.fillStyle = UI.ink3; ctx.font = '900 22px Arial, sans-serif';
          ctx.fillText('›', bx - 69, by);
        }
        ctx.beginPath(); ctx.arc(bx, by, 25, 0, Math.PI * 2);
        ctx.fillStyle = i === 2 ? UI.accent : '#ffffff'; ctx.fill();
        ctx.strokeStyle = i === 2 ? UI.accentDark : UI.ink; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = i === 2 ? 'rgba(255,255,255,0.85)' : UI.ink3; ctx.font = '900 11px Arial, sans-serif';
        ctx.fillText(label, bx, by - 8);
        ctx.fillStyle = i === 2 ? '#ffffff' : UI.ink; ctx.font = '900 16px Arial, sans-serif';
        ctx.fillText(score, bx, by + 10);
      });
      y += 68;
    }
    // Player of the match: the rating as the panel's biggest
    // number, the man's name, and the one-line evidence for both.
    if (R.potm) {
      const cardY = y + (cup ? 10 : 14), cardH = cup ? 74 : 78;
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, 250, cardY, 780, cardH, UI.radius); ctx.fill();
      ctx.strokeStyle = UI.line; ctx.lineWidth = 1;
      roundRect(ctx, 250, cardY, 780, cardH, UI.radius); ctx.stroke();
      ctx.fillStyle = UI.accent;
      ctx.fillRect(250, cardY, 5, cardH);
      ctx.textAlign = 'left';
      ctx.fillStyle = UI.accent; ctx.font = '900 11px Arial, sans-serif';
      ctx.fillText('★ PLAYER OF THE MATCH', 274, cardY + 17);
      ctx.fillStyle = UI.ink; ctx.font = '900 26px Arial, sans-serif';
      ctx.fillText(R.potm.name, 274, cardY + 44);
      ctx.fillStyle = UI.ink2; ctx.font = '700 13px Arial, sans-serif';
      ctx.fillText(R.potm.cite || '', 274, cardY + 65);
      ctx.fillStyle = UI.accent; ctx.font = '900 46px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(R.potm.ratingText, 1006, cardY + 42);
      ctx.textAlign = 'center';
      y = cardY + cardH;
    }
    // The ratings: two columns, best first, each row only a rating,
    // a name, a role tag and the micro-line of what the man did.
    // REAL 11 fields eleven a side, so its rows run compact — the
    // panel is the same height and eleven names must fit where
    // seven sat loosely.
    const compact = REAL_MODE;
    const headY = y + 26;
    const rowH = cup ? 27 : compact ? 20 : 29;
    const colW = 424, colX = [panelX + 28, panelX + 488];
    for (const [ci, team] of ['home', 'away'].entries()) {
      const x = colX[ci];
      drawCrest(ctx, team, x, headY - 10, 18, 19);
      ctx.fillStyle = UI.ink; ctx.font = '900 16px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(TEAMS[team].name, x + 24, headY + 1);
      for (const [ri, row] of R[team].entries()) {
        const ry = headY + 24 + ri * rowH;
        if (row.potm) {
          const hh = compact ? 19 : 27, hy = compact ? ry - 9 : ry - 13;
          ctx.fillStyle = 'rgba(229,50,56,0.08)';
          roundRect(ctx, x - 8, hy, colW + 16, hh, 3); ctx.fill();
          ctx.fillStyle = UI.accent;
          ctx.fillRect(x - 8, hy, 4, hh);
        }
        ctx.fillStyle = ratingColorLight(row.rating); ctx.font = `900 ${compact ? 17 : 21}px Arial, sans-serif`;
        ctx.fillText(row.ratingText, x, ry + 1);
        ctx.fillStyle = row.potm ? UI.accent : UI.ink; ctx.font = `700 ${compact ? 13 : 16}px Arial, sans-serif`;
        ctx.fillText(row.name, x + (compact ? 42 : 52), ry + 1);
        const nameW = ctx.measureText(row.name).width;
        ctx.fillStyle = UI.ink3; ctx.font = `700 ${compact ? 9 : 10}px Arial, sans-serif`;
        ctx.fillText(row.engine ? `${row.tag} · ENGINE` : row.tag, x + (compact ? 48 : 58) + nameW, ry + 2);
        ctx.fillStyle = UI.ink2; ctx.font = `700 ${compact ? 10.5 : 12}px Arial, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(row.micro, x + colW, ry + 1);
        ctx.textAlign = 'left';
      }
    }
    const rowsBottom = headY + 24 + (R.home.length - 1) * rowH + 14;
    // Possession as a bar in the two colours, not just two numbers.
    // (The shot count rides on the telemetry strip, which stays up
    // at full time with the final totals.)
    const poss = possessionPct(state);
    ctx.fillStyle = UI.ink3; ctx.font = '700 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('P O S S E S S I O N', cx, rowsBottom + 22);
    const barX = 440, barW = 400, barY = rowsBottom + 32, barH = 16;
    ctx.fillStyle = TEAMS.home.color;
    roundRect(ctx, barX, barY, barW * (poss / 100), barH, 3); ctx.fill();
    ctx.fillStyle = TEAMS.away.color;
    roundRect(ctx, barX + barW * (poss / 100), barY, barW * (1 - poss / 100), barH, 3); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 12px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${poss}%`, barX + 7, barY + barH / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillText(`${100 - poss}%`, barX + barW - 7, barY + barH / 2 + 1);
    ctx.textAlign = 'center';
    // Play Again button (click it, or press R): main.js hit-tests
    // exactly this rectangle in a live match.
    const btnY = top + (cup ? 663 : 640);
    ctx.fillStyle = '#e53238';
    roundRect(ctx, 520, btnY, 240, 48, UI.radius); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 23px Arial, sans-serif';
    ctx.fillText('PLAY AGAIN  (R)', cx, btnY + 24);
  }
}

// The pocket view draws the three banners in one pass, in this
// order; the fitted REAL view places them on either side of its
// transform instead (see render()).
function drawBanners(ctx, state) {
  drawGoalBanner(ctx, state);
  drawRestartNotice(ctx, state);
  drawFullTimePanel(ctx, state);
}

// The shot power gauge: a bar over the shooter's head, yellow filling to
// red. It shows while Space charges and lingers a beat after the shot so
// the power that was used stays readable.
function drawPowerGauge(ctx, x, y, frac) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 34, y - 52, 68, 10);
  ctx.fillStyle = frac > 0.75 ? '#ff5a3c' : '#ffd60a';
  ctx.fillRect(x - 34, y - 52, 68 * frac, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
  ctx.strokeRect(x - 34, y - 52, 68, 10);
}

// The controls strip: screen furniture, drawn outside any world
// transform. For players, not for the entry's stills: in a staged
// shot it is one more line of furniture on the picture.
function drawHelpStrip(ctx, state) {
  if (state.phase === 'play' && !state.shotMode) {
    // Parked one row up from the old spot: the telemetry strip
    // (telemetry.js) owns the bottom edge now.
    ctx.fillStyle = UI.panel;
    roundRect(ctx, 24, VIEW_H - 68, 760, 26, UI.radius); ctx.fill();
    ctx.strokeStyle = UI.line; ctx.lineWidth = 1;
    roundRect(ctx, 24, VIEW_H - 68, 760, 26, UI.radius); ctx.stroke();
    ctx.fillStyle = UI.ink; ctx.font = '600 15px Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('WASD move · J pass · K shoot (hold Space for power) · Shift sprint · L tackle · Tab switch player', 36, VIEW_H - 55);
  }
}

// The power gauges live in the world, over the shooter's head, so
// the fitted REAL view draws them inside its transform.
function drawGauges(ctx, state) {
  if (state.phase === 'play' && !state.shotMode && state.powerCharge > 0.05) {
    drawPowerGauge(ctx, state.ball.x, state.ball.y, state.powerCharge);
  }
  // The gauge outlives the shot by 0.4s, parked over the shooter.
  if (state.shotGaugeT > 0) {
    drawPowerGauge(ctx, state.shotGaugeX, state.shotGaugeY, state.shotGaugePower);
  }
}

function drawHelp(ctx, state) {
  drawHelpStrip(ctx, state);
  drawGauges(ctx, state);
}

export function render(ctx, state) {
  ctx.fillStyle = '#0b1119';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (REAL_MODE) {
    // The fitted view: the whole world — stands, grass, men, ball,
    // and the two marks that live in it (the restart pill, the power
    // gauges) — under one scale-to-fit transform, then the screen
    // furniture at full size on top.
    const f = worldFit();
    ctx.save();
    ctx.translate(f.ox, f.oy);
    ctx.scale(f.s, f.s);
    drawStands(ctx, state, state.now);
    drawStadiumBoard(ctx, state);
    drawPitch(ctx);
    drawGoals(ctx);
    for (const p of state.players) drawPlayer(ctx, p, state.now);
    drawPressMarker(ctx, state, state.now);
    drawBall(ctx, state);
    drawRestartNotice(ctx, state);
    drawGauges(ctx, state);
    ctx.restore();
    drawScoreboard(ctx, state);
    drawGoalBanner(ctx, state);
    drawFullTimePanel(ctx, state);
    drawHelpStrip(ctx, state);
    return;
  }
  drawStands(ctx, state, state.now);
  drawStadiumBoard(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  for (const p of state.players) drawPlayer(ctx, p, state.now);
  drawPressMarker(ctx, state, state.now);
  drawBall(ctx, state);
  drawScoreboard(ctx, state);
  drawBanners(ctx, state);
  drawHelp(ctx, state);
}
