// Boot and game loop: wires input, match, AI, physics and rendering, and
// handles the ?shot= stills. In shot mode the scene is posed once, one
// frame is rendered and the loop stops — a screenshot is a single frame.
// Two renderers draw the same state: the 3D night stadium (render3d.js,
// the default) and the original 2D canvas view (render.js). ?renderer=2d
// picks the 2D view; if WebGL is unavailable the game falls back to it.
//
// MECHANICS (each lives in the file named): a pre-match title card
// waits for a click or Enter before kick-off, and offers the game's
// two modes — POCKET 7-a-side and REAL 11, eleven a side on a
// real-proportioned pitch under a broadcast side camera (title.js,
// config.js settles the mode at load); 7-a-side in a 3-2-1 —
// charged shots — hold Space to fill the power gauge, release to shoot
// (ball.js); stamina — sprinting drains it and an empty tank slows a
// man down (players.js); counter-press and support runs — tactics.js
// phases the team, sends the nearest man to press on a curved run that
// closes a lane, drops a pivot between the defenders to build up, holds
// the weak side wide and runners into the space behind the defence; GK
// distribution — a keeper who takes the ball plays it to his most open
// teammate after a short hold (ai.js); the goal banner credits the
// scorer by name with the shot's speed and xG, and an assist when a
// pass fed him (ball.js files the shot, match.js settles the line); a
// live radar in the corner plots every man's position (radar.js); and
// the broadcast furniture — a LIVE pill, a momentum strip plotted from
// the real possession flow, and a lower-third ticker for kick-offs,
// goals and big saves (broadcast.js, events filed by match.js / ai.js);
// a telemetry strip along the bottom prints the match's running
// counts — pass completion, presses won, shots, the carrier's stamina
// (telemetry.js, counts filed by ball.js / ai.js / match.js); and at
// the whistle the full-time panel adds player ratings, a player of
// the match and a team xG bar, all computed from the per-player
// match record (ratings.js); Esc or P pauses a running match
// behind a menu in the same design (pause.js); and every screen
// speaks one visual language — white panels, ink type, the home
// red as the accent, both clubs' crests — owned by theme.js.
// The physics never knows which renderer is watching: the 2D fallback
// mirrors the same state the 3D view draws.
import { PITCH_K, VIEW_H, VIEW_W } from './config.js';
import { Input } from './input.js';
import { AudioFX } from './audio.js';
import { createMatch, restartMatch, updateMatch } from './match.js';
import { doPass, doPassToward, doShoot, shotAimY, doTackle, updateBall } from './ball.js';
import { autoSwitch, controlledPlayer, cycleControlled, movePlayerToward, updatePlayerTimers } from './players.js';
import { updateAI } from './ai.js';
import { render, screenToWorld } from './render.js';
import { createRenderer3D } from './render3d.js';
import { createRadar } from './radar.js';
import { createBroadcast } from './broadcast.js';
import { createTelemetry } from './telemetry.js';
import { createTitle } from './title.js';
import { createPause } from './pause.js';
import { injectTheme } from './theme.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);

// Pick the renderer before touching the canvas: a canvas that has taken
// a 2D context can never take a WebGL one, and vice versa. WebGL support
// is probed on a throwaway canvas so a failed probe costs nothing.
let renderer3d = null;
if (params.get('renderer') !== '2d' && typeof THREE !== 'undefined') {
  const probe = document.createElement('canvas');
  if (probe.getContext('webgl') || probe.getContext('experimental-webgl')) {
    try { renderer3d = createRenderer3D(canvas); } catch (e) { renderer3d = null; }
  }
}
let ctx = null;
if (!renderer3d) {
  ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
}
const drawFrame = renderer3d ? () => renderer3d.render(state) : () => render(ctx, state);

const audio = new AudioFX();
const state = createMatch(audio);
const input = new Input(canvas);
state.input = input;
// The 2D view owns the canvas→world mapping (identity except in
// REAL 11, whose pitch is fitted onto the stage): the click-pass and
// the shot-aim assist read the world copy of the mouse (input.wx/wy).
// The 3D view has no such mapping, so its mouse stays canvas-space,
// as it always has.
if (ctx) input.setMouseTransform(screenToWorld);
// The design system (theme.js) goes in before any overlay: the
// DOM furniture reads its variables, in shot mode too, where
// neither the title card nor the pause menu is ever created.
injectTheme(canvas.parentElement);
// The radar is a DOM overlay on the stage, shared by both renderers;
// created after the 3D HUD so it sits on top of it. The broadcast
// graphics (LIVE, momentum, ticker) layer over that in turn.
const radar = createRadar(canvas.parentElement);
const broadcast = createBroadcast(canvas.parentElement);
const telemetry = createTelemetry(canvas.parentElement);

const shot = params.get('shot');
if (shot) {
  applyShot(state, shot);
  state.now = 2.0; // a fixed clock so crowd bounce and blinks are stable
  drawFrame();
  radar.update(state);
  broadcast.update(state);
  telemetry.update(state);
  document.title = `Pocket Pitch — shot ${shot}`;
} else {
  let last = performance.now();
  let shotChargeT = 0;
  // The pre-match title card (title.js): the match waits frozen at
  // kick-off — the loop draws the posed stadium behind the card but
  // does not step the world — until the user clicks the card or
  // presses Enter. Shot mode never reaches this branch, and the
  // balance harness drives the modules directly, so nothing
  // automated can stall waiting on the card.
  let started = false;
  const title = createTitle(canvas.parentElement, () => { started = true; });
  // The pause menu (pause.js): Esc or P opens it over a running
  // match and the world simply stops stepping while it is up — the
  // clock lives in step(), so a paused match cannot drift — and
  // its tiles are the way back in, a restart, the other renderer
  // (a page-level fact like the mode, so a switch reloads with the
  // parameter flipped), the sound toggle, or out to the title (a
  // plain reload: the card is where an unstarted page lands).
  const pause = createPause(canvas.parentElement, {
    onResume: () => pause.close(),
    onRestart: () => { restartMatch(state); pause.close(); },
    onRenderer: () => {
      const q = new URLSearchParams(window.location.search);
      if (q.get('renderer') === '2d') q.delete('renderer'); else q.set('renderer', '2d');
      window.location.search = q.toString();
    },
    onSound: () => { audio.muted = !audio.muted; return audio.muted; },
    onQuit: () => window.location.reload(),
  });
  radar.el.style.visibility = 'hidden';
  broadcast.el.style.visibility = 'hidden';
  telemetry.el.style.visibility = 'hidden';
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!started && input.hit('Enter')) title.start();
    if (started) {
      radar.el.style.visibility = 'visible';
      broadcast.el.style.visibility = 'visible';
      telemetry.el.style.visibility = 'visible';
      // The pause toggle: never over the full-time panel (that
      // screen has its own way back in), and a staged still never
      // reaches this loop at all.
      if (state.phase !== 'fulltime' && (input.hit('Escape') || input.hit('KeyP'))) {
        if (pause.isOpen()) pause.close(); else pause.open();
      }
      if (!pause.isOpen()) step(dt);
      pause.update(state);
      radar.update(state);
      broadcast.update(state);
      telemetry.update(state);
    }
    drawFrame();
    input.consume();
    requestAnimationFrame(frame);
  }

  function step(dt) {
    audio.ensure();
    // Full time used to stop the world: frame() skipped step() entirely
    // in this phase, which left the restart handlers below unreachable
    // (R and the Play Again button both live in step) and froze the
    // match clock, so the LIVE dot and the crowd stopped breathing
    // behind the panel. Now the phase gets its own small branch: the
    // clock still advances (updateMatch counts state.now, then bails),
    // and the two ways back into a match actually fire.
    if (state.phase === 'fulltime') {
      if (input.hit('KeyR')) restartMatch(state);
      if (input.mouse.leftPressed &&
          input.mouse.x >= 520 && input.mouse.x <= 760 && input.mouse.y >= 680 && input.mouse.y <= 728) {
        restartMatch(state);
      }
      updateMatch(state, dt);
      return;
    }
    const me = controlledPlayer(state);
    if (state.phase === 'play') {
      // Movement: steer the controlled player with the same acceleration /
      // inertia model the AI uses, so he slides a little on a hard turn.
      const mv = input.moveVector();
      if (me.stagger <= 0) {
        movePlayerToward(me, me.x + mv.x * 70, me.y + mv.y * 70, dt, input.sprinting());
      }
      // Actions.
      if (input.hit('KeyJ')) doPass(state, me, true);
      if (input.hit('KeyK') && doShoot(state, me, 0.85, shotAimY(state, me))) {
        state.shotGaugeT = 0.4; state.shotGaugePower = 0.85;
        state.shotGaugeX = me.x; state.shotGaugeY = me.y;
      }
      if (input.hit('KeyL')) doTackle(state, me);
      if (input.hit('Tab')) cycleControlled(state);
      if (input.mouse.rightPressed) cycleControlled(state);
      if (input.mouse.leftPressed) {
        // Click toward a point: pass in that direction when we have the
        // ball — to the best-placed teammate that way (ball.js), not
        // simply to the most open man wherever he happens to be.
        if (state.ball.owner === me) {
          const dx = input.mouse.wx - me.x, dy = input.mouse.wy - me.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 40 * PITCH_K) doPassToward(state, me, input.mouse.wx, input.mouse.wy);
        }
      }
      // Space: hold to charge the shot, release to shoot.
      if (input.down('Space') && state.ball.owner === me) {
        shotChargeT += dt;
        state.powerCharge = Math.min(1, shotChargeT / 0.7);
      } else if (state.powerCharge > 0.05) {
        const charge = state.powerCharge;
        if (doShoot(state, me, 0.45 + charge * 0.55, shotAimY(state, me))) {
          state.shotGaugeT = 0.4; state.shotGaugePower = charge;
          state.shotGaugeX = me.x; state.shotGaugeY = me.y;
        }
        state.powerCharge = 0;
        shotChargeT = 0;
      } else {
        state.powerCharge = 0;
        shotChargeT = 0;
      }
      if (input.hit('KeyM')) audio.muted = !audio.muted;
      autoSwitch(state, dt);
    }
    if (state.shotGaugeT > 0) state.shotGaugeT -= dt;
    for (const p of state.players) updatePlayerTimers(p, dt);
    updateAI(state, dt);
    updateBall(state, dt);
    updateMatch(state, dt);
  }

  requestAnimationFrame(frame);
}
