// Boot and game loop: wires input, match, AI, physics and rendering, and
// handles the ?shot= stills. In shot mode the scene is posed once, one
// frame is rendered and the loop stops — a screenshot is a single frame.
import { VIEW_H, VIEW_W } from './config.js';
import { Input } from './input.js';
import { AudioFX } from './audio.js';
import { createMatch, restartMatch, updateMatch } from './match.js';
import { doPass, doShoot, doTackle, updateBall } from './ball.js';
import { autoSwitch, controlledPlayer, cycleControlled, movePlayerToward, updatePlayerTimers } from './players.js';
import { updateAI } from './ai.js';
import { render } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const audio = new AudioFX();
const state = createMatch(audio);
const input = new Input(canvas);
state.input = input;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(state, shot);
  state.now = 2.0; // a fixed clock so crowd bounce and blinks are stable
  render(ctx, state);
  document.title = `Pocket Pitch — shot ${shot}`;
} else {
  let last = performance.now();
  let shotChargeT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.phase !== 'fulltime') step(dt);
    render(ctx, state);
    input.consume();
    requestAnimationFrame(frame);
  }

  function step(dt) {
    audio.ensure();
    const me = controlledPlayer(state);
    if (state.phase === 'play') {
      // Movement: steer the controlled player with the same acceleration /
      // inertia model the AI uses, so he slides a little on a hard turn.
      const mv = input.moveVector();
      if (me.stagger <= 0) {
        movePlayerToward(me, me.x + mv.x * 70, me.y + mv.y * 70, dt, input.sprinting());
      }
      // Actions.
      if (input.hit('KeyJ')) doPass(state, me);
      if (input.hit('KeyK') && doShoot(state, me, 0.85)) {
        state.shotGaugeT = 0.4; state.shotGaugePower = 0.85;
        state.shotGaugeX = me.x; state.shotGaugeY = me.y;
      }
      if (input.hit('KeyL')) doTackle(state, me);
      if (input.hit('Tab')) cycleControlled(state);
      if (input.mouse.rightPressed) cycleControlled(state);
      if (input.mouse.leftPressed) {
        // Click toward a point: pass in that direction when we have the ball.
        if (state.ball.owner === me) {
          const dx = input.mouse.x - me.x, dy = input.mouse.y - me.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 40) doPass(state, me);
        }
      }
      // Space: hold to charge the shot, release to shoot.
      if (input.down('Space') && state.ball.owner === me) {
        shotChargeT += dt;
        state.powerCharge = Math.min(1, shotChargeT / 0.7);
      } else if (state.powerCharge > 0.05) {
        const charge = state.powerCharge;
        if (doShoot(state, me, 0.45 + charge * 0.55)) {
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
    if (input.hit('KeyR') && state.phase === 'fulltime') restartMatch(state);
    // Clicking Play Again on the full-time screen restarts too.
    if (state.phase === 'fulltime' && input.mouse.leftPressed &&
        input.mouse.x >= 520 && input.mouse.x <= 760 && input.mouse.y >= 512 && input.mouse.y <= 568) {
      restartMatch(state);
    }
    if (state.shotGaugeT > 0) state.shotGaugeT -= dt;
    for (const p of state.players) updatePlayerTimers(p, dt);
    updateAI(state, dt);
    updateBall(state, dt);
    updateMatch(state, dt);
  }

  requestAnimationFrame(frame);
}
