// Keyboard + mouse input: one object the game loop polls each frame.
// Keys are tracked by code so WASD and arrows both work; mouse position is
// kept in canvas coordinates for the click-pass and shot-aim assists,
// with a world-space copy (wx, wy) alongside: a view whose canvas is
// not the world — the 2D REAL 11 view fits a bigger pitch onto the
// stage — registers a transform (setMouseTransform) and the game
// logic reads the world copy, while screen-space hit tests (the
// full-time Play Again button) keep reading the canvas copy.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered: cleared by consume() each frame
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, left: false, leftPressed: false, rightPressed: false };
    this._canvas = canvas;
    this._toWorld = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      const w = this._toWorld ? this._toWorld(this.mouse.x, this.mouse.y) : null;
      this.mouse.wx = w ? w.x : this.mouse.x;
      this.mouse.wy = w ? w.y : this.mouse.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
      if (e.button === 2) this.mouse.rightPressed = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.left = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Register a canvas→world coordinate transform (or null for the
  // identity views). Set once by main.js for the active renderer.
  setMouseTransform(fn) { this._toWorld = fn; }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  // Movement vector from WASD / arrows, normalised.
  moveVector() {
    let x = 0, y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }
  sprinting() { return this.down('ShiftLeft') || this.down('ShiftRight'); }
  // Called at the end of every frame so edge triggers fire exactly once.
  consume() { this.pressed.clear(); this.mouse.leftPressed = false; this.mouse.rightPressed = false; }
}
