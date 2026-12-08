// Rendering (3D): the same match state drawn with Three.js as a floodlit
// night stadium — a textured pitch, tiered stands with a crowd that leaps
// at the scoring end, glowing ad boards, and little three-dimensional
// footballers whose legs swing on the same runPhase the 2D figures use.
// The game logic never knows this file exists: main.js picks a renderer,
// and everything here only reads state. Coordinates map 10 px to one
// world unit with the pitch centre at the origin, and pitch -y (up the
// screen in 2D) points down -z, so the broadcast camera sitting south of
// the pitch sees the game the same way round as the 2D view.
import { GOAL_DEPTH, GOAL_W, GOAL_Y0, GOAL_Y1, LAST_MINUTE_WARN, MARK, MATCH_SECONDS, PITCH, REAL_MODE, SHOT_SPEED, TEAMS, VIEW_H, VIEW_W, crowdHash } from './config.js';
import { clockText, goalLogText, goalScorerText, possessionPct } from './match.js';
import { computeRatings, ratingColorLight } from './ratings.js';
import { crestSVG } from './theme.js';
import { shotAimY } from './ball.js';

const S = 10; // game pixels per world unit
const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;
const wx = (px) => (px - CX) / S;
const wz = (py) => (py - CY) / S;

const SKIN_TONES = ['#f6cfa4', '#d99e6f', '#9c6a44'];
const HAIR_COLORS = ['#221812', '#4a2c14', '#0d0d0d', '#6e6e6e'];

// The 3D kits run hotter than the shared 2D palette: a true red and a
// deep blue, so the two teams still separate at thumbnail size under
// floodlights and ACES tone mapping instead of washing out to pastel.
const KIT3D = {
  home: { color: '#ff1f26', dark: '#a5121a' },
  away: { color: '#0a4bd6', dark: '#06307f' },
};

// ---------------------------------------------------------------- HUD ---
// The 3D view keeps its words in the DOM: the score and clock stay crisp
// at any camera angle, and the FULL TIME panel can reuse the exact
// button rectangle main.js already hit-tests for the 2D screen. Every
// element is pointer-events:none so input keeps flowing to the canvas.
function buildHud(stage) {
  const style = document.createElement('style');
  style.textContent = `
    #hud3d { position:absolute; inset:0; pointer-events:none; font-family:Arial, Helvetica, sans-serif; overflow:hidden; }
    #hud3d .bug { position:absolute; left:24px; top:12px; display:flex; align-items:stretch; height:44px;
      border:1px solid #05080e; border-radius:2px; overflow:hidden; color:#fff;
      background:var(--ui-panel); box-shadow:0 3px 8px rgba(0,0,0,0.55); }
    #hud3d .bug .clock { display:flex; align-items:center; padding:0 13px; background:var(--ui-panel);
      font-weight:900; font-size:22px; font-family:Arial, Helvetica, sans-serif; color:var(--ui-ink); }
    #hud3d .bug .clock.ftime { font-size:15px; letter-spacing:1px; }
    #hud3d .bug .chip { display:flex; align-items:center; padding:0 12px; font-weight:900; font-size:19px; letter-spacing:0.5px;
      border-left:1px solid rgba(0,0,0,0.4); }
    #hud3d .bug .chip svg { margin-right:7px; }
    #hud3d .bug .chip.h { background:#e53238; }
    #hud3d .bug .chip.a { background:#2b6fe0; }
    #hud3d .bug .nums { display:flex; align-items:center; padding:0 14px; background:#101f3c; font-weight:900; font-size:24px;
      border-left:1px solid rgba(0,0,0,0.4); }
    #hud3d .goal { position:absolute; left:425px; top:150px; width:430px; padding:10px 0 14px; text-align:center;
      background:var(--ui-panel); border:1px solid var(--ui-line); border-top:5px solid var(--ui-accent);
      border-radius:var(--ui-radius); box-shadow:var(--ui-shadow); display:none; }
    #hud3d .goal .big { font-weight:900; font-size:46px; color:var(--ui-accent); line-height:1.05; }
    #hud3d .goal .sub { font-weight:700; font-size:18px; color:var(--ui-ink); }
    #hud3d .goal .scorer { margin-top:4px; font-weight:700; font-size:15px; color:var(--ui-ink2); white-space:nowrap; }
    #hud3d .notice { position:absolute; left:530px; top:146px; width:220px; height:40px; line-height:40px; text-align:center;
      background:var(--ui-panel); border:1px solid var(--ui-line); border-radius:var(--ui-radius);
      box-shadow:0 3px 10px rgba(6,12,24,0.3); font-weight:700; font-size:20px; color:var(--ui-ink); display:none; }
    #hud3d .help { position:absolute; left:24px; bottom:42px; padding:5px 12px; background:var(--ui-panel);
      border:1px solid var(--ui-line); border-radius:var(--ui-radius); box-shadow:0 3px 10px rgba(6,12,24,0.3);
      font-weight:600; font-size:15px; color:var(--ui-ink); display:none; }
    #hud3d .gauge { position:absolute; left:50%; bottom:44px; transform:translateX(-50%); width:300px;
      text-align:center; display:none; }
    #hud3d .gauge .lab { font-weight:900; font-size:14px; letter-spacing:3px; color:#fff;
      text-shadow:0 1px 4px rgba(0,0,0,0.9); margin-bottom:5px; }
    #hud3d .gauge .track { height:18px; background:rgba(0,0,0,0.68); border:2px solid rgba(255,255,255,0.9);
      border-radius:3px; overflow:hidden; }
    #hud3d .gauge i { display:block; height:100%; background:#ffd60a; }
    #hud3d .ft { position:absolute; inset:0; background:rgba(8,14,28,0.72); display:none; }
    #hud3d .ft .panel { position:absolute; left:170px; top:40px; width:940px; height:712px; background:var(--ui-panel);
      border:1px solid var(--ui-line); border-top:6px solid var(--ui-accent); border-radius:var(--ui-radius);
      box-shadow:var(--ui-shadow); text-align:center; color:var(--ui-ink); }
    #hud3d .ft .title { margin-top:12px; font-weight:900; font-size:40px; color:var(--ui-ink); letter-spacing:1px; }
    #hud3d .ft .score { margin-top:6px; font-weight:900; font-size:50px; }
    #hud3d .ft .winner { margin:12px auto 0; width:500px; padding:7px 0; border-radius:var(--ui-radius); font-weight:900; font-size:24px; color:#fff; background:#54677f; }
    #hud3d .ft .scorers { margin:10px 44px 0; font-weight:700; font-size:16px; line-height:1.45; color:var(--ui-ink2); }
    #hud3d .ft .xg { margin-top:10px; }
    #hud3d .ft .xg .xglab { font-weight:700; font-size:11px; letter-spacing:2px; color:var(--ui-ink3); }
    #hud3d .ft .xg .xgbar { margin-top:6px; display:flex; align-items:center; justify-content:center; gap:12px; }
    #hud3d .ft .xg .xv { font-weight:900; font-size:17px; width:46px; }
    #hud3d .ft .xg .xv.xh { text-align:right; }
    #hud3d .ft .xg .xv.xa { text-align:left; }
    #hud3d .ft .xg .track { display:flex; width:500px; height:16px; border-radius:3px; overflow:hidden; }
    #hud3d .ft .xg .track .xh { background:#e53238; }
    #hud3d .ft .xg .track .xa { background:#2b6fe0; }
    #hud3d .ft .potm { margin:10px 80px 0; height:78px; display:none; align-items:center; text-align:left;
      background:#ffffff; border:1px solid var(--ui-line); border-left:5px solid var(--ui-accent);
      border-radius:var(--ui-radius); padding:0 24px; box-sizing:border-box; }
    #hud3d .ft .potm .plab { font-weight:900; font-size:11px; letter-spacing:2px; color:var(--ui-accent); }
    #hud3d .ft .potm .pname { font-weight:900; font-size:26px; margin-top:3px; }
    #hud3d .ft .potm .pcite { font-weight:700; font-size:13px; color:var(--ui-ink2); margin-top:3px; }
    #hud3d .ft .potm .prate { margin-left:auto; font-weight:900; font-size:46px; color:var(--ui-accent); }
    #hud3d .ft .ratings { margin:12px 28px 0; display:none; gap:32px; text-align:left; }
    #hud3d .ft .ratings .col { flex:1; }
    #hud3d .ft .ratings .rhead { font-weight:900; font-size:16px; display:flex; align-items:center; gap:8px; }
    #hud3d .ft .ratings .rhead svg { flex:none; }
    #hud3d .ft .ratings .rrow { display:flex; align-items:baseline; height:29px; margin-top:0; border-radius:3px; }
    #hud3d .ft .ratings .rrow.first { margin-top:9px; }
    #hud3d .ft .ratings .rrow.best { background:rgba(229,50,56,0.08); box-shadow:inset 4px 0 0 var(--ui-accent); margin-left:-8px; padding-left:8px; }
    #hud3d .ft .ratings .rr { font-weight:900; font-size:21px; width:46px; }
    #hud3d .ft .ratings .rn { font-weight:700; font-size:16px; }
    #hud3d .ft .ratings .rt { font-weight:700; font-size:10px; letter-spacing:1px; color:var(--ui-ink3); margin-left:7px; }
    #hud3d .ft .ratings .rm { margin-left:auto; font-weight:700; font-size:12.5px; color:var(--ui-ink2); }
    #hud3d .ft .possbar { margin:12px auto 0; width:400px; }
    #hud3d .ft .possbar .lab { font-weight:700; font-size:11px; letter-spacing:2px; color:var(--ui-ink3); margin-bottom:5px; }
    #hud3d .ft .possbar .track { display:flex; height:16px; border-radius:3px; overflow:hidden; }
    #hud3d .ft .possbar .ph { background:#e53238; color:#fff; font-weight:900; font-size:12px; line-height:16px; text-align:left; padding-left:7px; box-sizing:border-box; }
    #hud3d .ft .possbar .pa { background:#2b6fe0; color:#fff; font-weight:900; font-size:12px; line-height:16px; text-align:right; padding-right:7px; box-sizing:border-box; }
    #hud3d .ft .cuprun { margin-top:12px; display:none; align-items:center; justify-content:center; gap:12px; }
    #hud3d .ft .cuprun .bdg { width:54px; height:54px; border-radius:50%; border:2.5px solid var(--ui-ink);
      background:#ffffff; display:flex; flex-direction:column; align-items:center; justify-content:center; }
    #hud3d .ft .cuprun .bdg .rl { font-weight:900; font-size:10.5px; color:var(--ui-ink3); }
    #hud3d .ft .cuprun .bdg .rs { font-weight:900; font-size:15px; color:var(--ui-ink); margin-top:1px; }
    #hud3d .ft .cuprun .bdg.fin { background:var(--ui-accent); border-color:var(--ui-accent-dark); }
    #hud3d .ft .cuprun .bdg.fin .rl { color:rgba(255,255,255,0.85); }
    #hud3d .ft .cuprun .bdg.fin .rs { color:#fff; }
    #hud3d .ft .cuprun .arr { font-weight:900; font-size:22px; color:var(--ui-ink3); }
    #hud3d .ft .panel.real .ratings { margin-top:8px; }
    #hud3d .ft .panel.real .rrow { height:21px; }
    #hud3d .ft .panel.real .rrow.first { margin-top:6px; }
    #hud3d .ft .panel.real .rr { font-size:17px; width:38px; }
    #hud3d .ft .panel.real .rn { font-size:13.5px; }
    #hud3d .ft .panel.real .rm { font-size:11px; }
    #hud3d .ft .panel.withcup { top:24px; height:728px; }
    #hud3d .ft .panel.withcup .rrow { height:27px; }
    #hud3d .ft .panel.withcup .cuprun .bdg { width:50px; height:50px; }
    #hud3d .ft .panel.withcup .possbar .lab { display:none; }
    #hud3d .ft .panel.withcup .possbar { margin-top:6px; }
    #hud3d .ft .panel.withcup .potm { height:72px; margin-top:8px; }
    #hud3d .ft .panel.withcup .ratings { margin-top:8px; }
    #hud3d .ft .panel.withcup .cuprun { margin-top:8px; }
    #hud3d .ft .panel.withcup .possbar { margin-top:8px; }
    #hud3d .ft .panel.withcup .xg { margin-top:8px; }
    #hud3d .ft .again { position:absolute; left:520px; top:680px; width:240px; height:48px; line-height:48px;
      background:#e53238; border-radius:var(--ui-radius); box-shadow:0 4px 14px rgba(6,12,24,0.35);
      font-weight:900; font-size:23px; color:#fff; text-align:center; }
  `;
  stage.appendChild(style);
  const hud = document.createElement('div');
  hud.id = 'hud3d';
  hud.innerHTML = `
    <div class="bug"><span class="clock">00:00</span><span class="chip h">${crestSVG('home', 27)}COM</span><span class="nums">0 — 0</span><span class="chip a">${crestSVG('away', 27)}WAV</span></div>
    <div class="goal"><div class="big">GOAL!</div><div class="sub"></div><div class="scorer"></div></div>
    <div class="notice"></div>
    <div class="help">WASD move · J pass · K shoot (hold Space for power) · Shift sprint · L tackle · Tab switch player</div>
    <div class="gauge"><div class="lab">POWER</div><div class="track"><i></i></div></div>
    <div class="ft"><div class="panel"><div class="title">FULL TIME</div>
      <div class="winner"></div><div class="score"></div>
      <div class="scorers"></div>
      <div class="xg"><div class="xglab">EXPECTED GOALS (xG)</div><div class="xgbar"><span class="xv xh"></span><div class="track"><div class="xh"></div><div class="xa"></div></div><span class="xv xa"></span></div></div>
      <div class="cuprun"><div class="bdg"><span class="rl">QF</span><span class="rs">2-0</span></div><div class="arr">›</div><div class="bdg"><span class="rl">SF</span><span class="rs">3-1</span></div><div class="arr">›</div><div class="bdg fin"><span class="rl">FINAL</span><span class="rs">3-2</span></div></div>
      <div class="potm"><div class="pleft"><div class="plab">★ PLAYER OF THE MATCH</div><div class="pname"></div><div class="pcite"></div></div><div class="prate"></div></div>
      <div class="ratings"><div class="col ch"><div class="rhead"></div><div class="rows"></div></div><div class="col ca"><div class="rhead"></div><div class="rows"></div></div></div>
      <div class="possbar"><div class="lab">POSSESSION</div><div class="track"><div class="ph"></div><div class="pa"></div></div></div>
      </div>
      <div class="again">PLAY AGAIN&nbsp; (R)</div></div>`;
  stage.appendChild(hud);
  return {
    root: hud,
    nums: hud.querySelector('.nums'),
    clock: hud.querySelector('.clock'),
    goal: hud.querySelector('.goal'),
    goalSub: hud.querySelector('.goal .sub'),
    goalScorer: hud.querySelector('.goal .scorer'),
    notice: hud.querySelector('.notice'),
    help: hud.querySelector('.help'),
    gauge: hud.querySelector('.gauge'),
    gaugeFill: hud.querySelector('.gauge i'),
    ft: hud.querySelector('.ft'),
    ftPanel: hud.querySelector('.ft .panel'),
    ftCup: hud.querySelector('.ft .cuprun'),
    ftScore: hud.querySelector('.ft .score'),
    ftScorers: hud.querySelector('.ft .scorers'),
    ftPossH: hud.querySelector('.ft .possbar .ph'),
    ftPossA: hud.querySelector('.ft .possbar .pa'),
    ftWinner: hud.querySelector('.ft .winner'),
    ftAgain: hud.querySelector('.ft .again'),
    ftXgH: hud.querySelector('.ft .xg .xv.xh'),
    ftXgA: hud.querySelector('.ft .xg .xv.xa'),
    ftXgBarH: hud.querySelector('.ft .xg .track .xh'),
    ftXgBarA: hud.querySelector('.ft .xg .track .xa'),
    ftPotm: hud.querySelector('.ft .potm'),
    ftPotmName: hud.querySelector('.ft .potm .pname'),
    ftPotmCite: hud.querySelector('.ft .potm .pcite'),
    ftPotmRate: hud.querySelector('.ft .potm .prate'),
    ftRatings: hud.querySelector('.ft .ratings'),
    ftHeadH: hud.querySelector('.ft .ratings .ch .rhead'),
    ftHeadA: hud.querySelector('.ft .ratings .ca .rhead'),
    ftRowsH: hud.querySelector('.ft .ratings .ch .rows'),
    ftRowsA: hud.querySelector('.ft .ratings .ca .rows'),
  };
}

// ------------------------------------------------------------ textures ---
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  return tex;
}

// The pitch markings, drawn on a canvas exactly as the 2D renderer paints
// them, then laid over the 3D ground plane.
function pitchTexture() {
  return canvasTexture(2048, 1000, (g, W, H) => {
    for (let i = 0; i < 12; i++) {
      g.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
      g.fillRect((i * W) / 12, 0, W / 12 + 1, H);
    }
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 6;
    g.strokeRect(3, 3, W - 6, H - 6);
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, MARK.circle * (W / PITCH.w), 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(W / 2, H / 2, 8, 0, Math.PI * 2); g.fill();
    const sx = W / PITCH.w, sy = H / PITCH.h;
    for (const side of [0, 1]) {
      const bx = side === 0 ? 0 : W;
      const dir = side === 0 ? 1 : -1;
      g.strokeRect(Math.min(bx, bx + dir * MARK.boxD * sx), H / 2 - (MARK.boxW / 2) * sy, MARK.boxD * sx, MARK.boxW * sy);
      g.strokeRect(Math.min(bx, bx + dir * MARK.sixD * sx), H / 2 - (MARK.sixW / 2) * sy, MARK.sixD * sx, MARK.sixW * sy);
      g.beginPath(); g.arc(bx + dir * MARK.spot * sx, H / 2, 8, 0, Math.PI * 2); g.fill();
    }
  });
}

function ballTexture() {
  return canvasTexture(256, 128, (g, W, H) => {
    g.fillStyle = '#f7f7f7'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1b1b1b';
    const spots = [[32, 30], [96, 62], [160, 26], [224, 60], [64, 104], [128, 96], [200, 108], [16, 78], [240, 14]];
    for (const [x, y] of spots) {
      g.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        const px = x + Math.cos(a) * 13, py = y + Math.sin(a) * 13;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.fill();
    }
  });
}

function netTexture() {
  const tex = canvasTexture(128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    for (let i = 0; i <= W; i += 16) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function numberTexture(num) {
  return canvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#ffffff';
    g.font = '900 84px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num), 64, 70);
  });
}

function boardTexture(lines, accent) {
  return canvasTexture(512, 128, (g, W, H) => {
    g.fillStyle = '#182a47'; g.fillRect(0, 0, W, H);
    g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(4, 4, W - 8, H - 8);
    g.fillStyle = '#ffffff';
    g.font = '900 62px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lines, W / 2, H / 2 - 4);
    g.fillStyle = accent;
    g.fillRect(60, H - 26, W - 120, 8);
  });
}

// ------------------------------------------------------------- figures ---
// One footballer built from primitives, facing +x in local space: legs on
// hip pivots, a shirt torso with his number on the back, arms on shoulder
// pivots, a head with a cap of hair. The keeper's hands are white gloves.
function buildFigure(p) {
  const kit3d = KIT3D[p.team];
  // A strong emissive in the shirt colour keeps the kits reading as
  // themselves under night lighting instead of washing out to pastel.
  const kit = new THREE.MeshStandardMaterial({ color: kit3d.color, roughness: 0.75, emissive: kit3d.color, emissiveIntensity: 0.38 });
  const kitDark = new THREE.MeshStandardMaterial({ color: kit3d.dark, roughness: 0.8, emissive: kit3d.dark, emissiveIntensity: 0.25 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN_TONES[Math.floor(crowdHash(p.num * 13 + (p.team === 'away' ? 5 : 0)) * 3) % 3], roughness: 0.7 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR_COLORS[Math.floor(crowdHash(p.num * 13 + (p.team === 'away' ? 5 : 0) + 40) * 4) % 4], roughness: 0.95 });
  const white = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.85 });
  const boot = new THREE.MeshStandardMaterial({ color: '#161616', roughness: 0.6 });

  const g = new THREE.Group();
  // Yaw first, then the local pitch: a staged pose (dive, slide, lunge)
  // tips the body in its own frame before facing turns it to the ball.
  g.rotation.order = 'YXZ';
  const add = (mesh, x, y, z, parent) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    (parent || g).add(mesh);
    return mesh;
  };
  // Legs: a shorts thigh and a sock shin ending in a boot, hung from a hip
  // pivot so the whole leg swings as one pendulum.
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0, 1.62, side * 0.3);
    g.add(hip);
    const thigh = add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.4), white), 0.04, -0.36, 0, hip);
    thigh.castShadow = true;
    add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.72, 0.32), kit), 0.02, -1.06, 0, hip);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.34), boot), 0.1, -1.5, 0, hip);
    legs.push(hip);
  }
  // Shorts and torso.
  add(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.5, 0.86), white), 0, 1.78, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.06, 0.98), kit), 0, 2.32, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 1.0), white), 0, 2.82, 0); // shoulder trim
  // His number, on his back.
  const numPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshBasicMaterial({ map: numberTexture(p.num), transparent: true })
  );
  numPlane.position.set(-0.48, 2.36, 0);
  numPlane.rotation.y = -Math.PI / 2;
  g.add(numPlane);
  // Arms on shoulder pivots; the hands are spheres (gloves for the GK).
  const arms = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.05, 2.78, side * 0.62);
    g.add(sh);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.3), kitDark), 0, -0.45, 0, sh);
    const hand = add(new THREE.Mesh(new THREE.SphereGeometry(p.role === 'GK' ? 0.19 : 0.12, 10, 8), p.role === 'GK' ? white : skin), 0, -0.98, 0, sh);
    hand.castShadow = true;
    arms.push(sh);
  }
  // Head: face sphere with a hair cap swept over the top and back.
  add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), skin), 0.1, 3.24, 0);
  const cap = add(new THREE.Mesh(new THREE.SphereGeometry(0.355, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair), 0.06, 3.28, 0);
  cap.rotation.z = -0.5;
  return { group: g, legs, arms, kitMat: kit };
}

// Markers that must not rotate with the body: selection ring, the pointer
// triangle, and the stamina bar that floats over his head.
function buildMarkers(p) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.65, 40),
    new THREE.MeshBasicMaterial({ color: '#ffd60a', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.visible = false;
  g.add(ring);
  const tri = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 1.35, 4),
    new THREE.MeshBasicMaterial({ color: '#00e5ff' })
  );
  tri.rotation.x = Math.PI; // point down at his head
  tri.position.y = 7.1;
  tri.visible = false;
  g.add(tri);
  // Stamina bar: a small colour strip over a dark frame. Two traps made
  // earlier versions read as pale floating slabs: at 3.4 world units wide
  // the bar rivalled the (1.5x) players themselves in the close cover
  // camera, and a raw hex on an unlit basic material is brightened by the
  // renderer's sRGB output pass until a mid green comes out mint-white.
  // So the bar stays v3.1-sized, its empty remainder is opaque near-black,
  // and the fill colour is pre-converted (see syncFigure) so the hex the
  // author picked is the hex that reaches the screen.
  const bar = new THREE.Group();
  bar.position.y = 6.05;
  // toneMapped:false + a pre-converted colour is what makes the authored
  // hex reach the screen unchanged under this renderer's ACES + sRGB
  // output (measured on the vendored three r128: either step alone still
  // washes a mid green out to mint).
  const barFrameMat = new THREE.MeshBasicMaterial({ color: 0x05080c, toneMapped: false });
  barFrameMat.color.convertSRGBToLinear();
  const barFrame = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 0.56), barFrameMat);
  barFrame.position.z = -0.01;
  bar.add(barFrame);
  const barBgMat = new THREE.MeshBasicMaterial({ color: 0x0a0d11, toneMapped: false });
  barBgMat.color.convertSRGBToLinear();
  const barBg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), barBgMat);
  bar.add(barBg);
  const barFg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), new THREE.MeshBasicMaterial({ color: '#37d67a', toneMapped: false }));
  barFg.position.z = 0.01;
  bar.add(barFg);
  g.add(bar);
  return { group: g, ring, tri, bar, barFg };
}

// -------------------------------------------------------------- stadium ---
function buildStadium(scene) {
  const world = new THREE.Group();
  scene.add(world);
  const concrete = new THREE.MeshStandardMaterial({ color: '#0e1622', roughness: 1 });
  const concrete2 = new THREE.MeshStandardMaterial({ color: '#131e2d', roughness: 1 });

  // The bowl is built off the pitch's own half-extents, in world
  // units (10px = 1 unit): every anchor below — stands, boards,
  // towers, crowd spans — follows the grass when the pitch grows,
  // which REAL 11's did in v3.12.1 (1522px wide, so halfL is 76.1).
  const halfL = PITCH.w / 20, halfD = PITCH.h / 20;

  // Ground: apron turf around the pitch, then the dark bowl floor.
  // The apron grew with the v3.8 pitch so the stands still sit on it.
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(PITCH.w / 10 + 56, PITCH.h / 10 + 56), new THREE.MeshStandardMaterial({ color: '#1a5c29', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.03;
  apron.receiveShadow = true;
  world.add(apron);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(420, 320), new THREE.MeshStandardMaterial({ color: '#04070d', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.09;
  world.add(floor);

  // Crowd: two instanced meshes (bodies and heads) share one transform
  // list, so a goal celebration only rewrites matrices, never geometry.
  const crowdBase = []; // {x, y, z, side} side: -1 west half, +1 east half
  const crowdColors = [];
  function crowdRow(x0, x1, z, y, n) {
    for (let k = 0; k < n; k++) {
      const x = x0 + ((k + 0.5) / n) * (x1 - x0) + (crowdHash(crowdBase.length * 7 + 11) - 0.5) * 0.7;
      crowdBase.push({ x, y, z: z + (crowdHash(crowdBase.length * 7 + 23) - 0.5) * 0.5, side: x < 0 ? -1 : 1 });
    }
  }
  function crowdCol(z0, z1, x, y, n) {
    for (let k = 0; k < n; k++) {
      const z = z0 + ((k + 0.5) / n) * (z1 - z0) + (crowdHash(crowdBase.length * 7 + 11) - 0.5) * 0.7;
      crowdBase.push({ x: x + (crowdHash(crowdBase.length * 7 + 23) - 0.5) * 0.5, y, z, side: x < 0 ? -1 : 1 });
    }
  }
  // One stand: concrete steps rising away from the pitch, crowd on top.
  // The anchor lines sit just outside the pitch edges (halfD and
  // halfL above), so the bowl follows the grass when the pitch grows.
  function stand(cx, cz, alongX, rows, flip) {
    for (let r = 0; r < rows; r++) {
      const off = 4.2 + r * 3.1;
      const y = 0.9 + r * 1.25;
      const step = new THREE.Mesh(new THREE.BoxGeometry(alongX ? PITCH.w / 10 + 16 : 3.4, 1.1 + r * 1.25, alongX ? 3.4 : PITCH.h / 10 + 22), r % 2 ? concrete : concrete2);
      step.position.set(alongX ? cx : cx + flip * off, (1.1 + r * 1.25) / 2 - 0.05, alongX ? cz + flip * off : cz);
      world.add(step);
      if (alongX) crowdRow(-(halfL + 5), halfL + 5, cz + flip * off, y + 0.55, REAL_MODE ? 124 : 98);
      else crowdCol(-(halfD + 6), halfD + 6, cx + flip * off, y + 0.55, REAL_MODE ? 84 : 62);
    }
  }
  stand(0, -(halfD + 0.5), true, 6, -1); // north, behind the scoreboard side
  stand(0, halfD + 0.5, true, 6, 1); // south, under the camera
  stand(-(halfL + 0.2), 0, false, 4, -1); // west, behind the home goal
  stand(halfL + 0.2, 0, false, 4, 1); // east

  const bodyGeo = new THREE.BoxGeometry(0.66, 0.9, 0.5);
  const headGeo = new THREE.SphereGeometry(0.19, 6, 5);
  const crowdBody = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), crowdBase.length);
  const crowdHead = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), crowdBase.length);
  const palette = ['#ff1f26', '#f2f2f2', '#0a4bd6', '#f2f2f2'];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < crowdBase.length; i++) {
    const h = crowdHash(i + 900);
    crowdColors.push(h < 0.4 ? palette[0] : h < 0.75 ? palette[1] : palette[2]);
    crowdBody.setColorAt(i, tmpColor.set(crowdColors[i]));
    crowdHead.setColorAt(i, tmpColor.set(SKIN_TONES[i % 3]));
  }
  world.add(crowdBody); world.add(crowdHead);

  // Ad boards around the pitch, lit panels with the cup's own words.
  const boardTexts = [['POCKET PITCH', '#ffd60a'], ['3-MIN CUP', '#38e1ff'], ['COMETS', '#ff6b6e'], ['WAVES', '#6ea8ff']];
  function adBoard(x, z, rotY, idx) {
    const [text, accent] = boardTexts[idx % boardTexts.length];
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(15, 2.0, 0.4),
      new THREE.MeshBasicMaterial({ map: boardTexture(text, accent) })
    );
    m.position.set(x, 1.0, z);
    m.rotation.y = rotY;
    world.add(m);
  }
  // The runs are centred on the pitch and sized off its extents, so
  // a bigger pitch gets more boards at the same spacing.
  const boardsNS = Math.round((2 * halfL - 15) / 17) + 1;
  for (let k = 0; k < boardsNS; k++) {
    adBoard((k - (boardsNS - 1) / 2) * 17, -(halfD + 3.7), 0, k);
    adBoard((k - (boardsNS - 1) / 2) * 17, halfD + 3.7, Math.PI, k + 2);
  }
  const boardsEW = Math.max(5, Math.round((2 * halfD - 15) / 16.5) + 1);
  for (let k = 0; k < boardsEW; k++) {
    adBoard(-(halfL + 3.5), (k - (boardsEW - 1) / 2) * 16.5, Math.PI / 2, k + 1);
    adBoard(halfL + 3.5, (k - (boardsEW - 1) / 2) * 16.5, -Math.PI / 2, k + 3);
  }

  // Floodlight towers at the four corners: a pole, a lamp head of
  // emissive panels, and a faint volumetric cone aimed at the pitch.
  const poleMat = new THREE.MeshStandardMaterial({ color: '#39465a', roughness: 0.9 });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fff6d8' });
  for (const [fx, fz] of [[-(halfL + 19), -(halfD + 15)], [halfL + 19, -(halfD + 15)], [-(halfL + 19), halfD + 15], [halfL + 19, halfD + 15]]) {
    const tower = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 25, 8), poleMat);
    pole.position.y = 12.5;
    tower.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.6, 0.4), new THREE.MeshStandardMaterial({ color: '#141c2a', roughness: 0.8 }));
    head.position.y = 25.6;
    tower.add(head);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), lampMat);
      lamp.position.set(-1.7 + c * 1.7, 25.15 + r * 1.05, 0.22);
      tower.add(lamp);
    }
    tower.position.set(fx, 0, fz);
    tower.lookAt(0, 0, 0);
    world.add(tower);
  }

  // Confetti over the celebrating end, parked invisible until a goal.
  const confettiGeo = new THREE.BufferGeometry();
  const cPos = new Float32Array(240 * 3);
  const cCol = new Float32Array(240 * 3);
  const tmp = new THREE.Color();
  for (let k = 0; k < 240; k++) {
    cPos[k * 3] = (crowdHash(k + 3100) - 0.5) * (REAL_MODE ? 190 : 145);
    cPos[k * 3 + 1] = 3 + crowdHash(k + 3500) * 14;
    cPos[k * 3 + 2] = (crowdHash(k + 3900) - 0.5) * (REAL_MODE ? 108 : 82);
    tmp.set(crowdHash(k + 4200) < 0.7 ? '#ffffff' : '#ffd60a');
    cCol[k * 3] = tmp.r; cCol[k * 3 + 1] = tmp.g; cCol[k * 3 + 2] = tmp.b;
  }
  confettiGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  confettiGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
  const confetti = new THREE.Points(confettiGeo, new THREE.PointsMaterial({ size: 0.8, vertexColors: true, transparent: true, opacity: 0.95 }));
  confetti.visible = false;
  confetti.frustumCulled = false; // its flecks move; the build-time bounds would lie
  world.add(confetti);
  // Each fleck's home column and its two hashed paces — how much of
  // the fall it has already spent when the celebration starts, and
  // how fast it rains. syncCrowd rewrites the positions from these
  // every frame the confetti is in the air.
  const confettiBase = { x: new Float32Array(240), z: new Float32Array(240), seed: new Float32Array(240), pace: new Float32Array(240) };
  for (let k = 0; k < 240; k++) {
    confettiBase.x[k] = cPos[k * 3];
    confettiBase.z[k] = cPos[k * 3 + 2];
    confettiBase.seed[k] = crowdHash(k + 4700);
    confettiBase.pace[k] = crowdHash(k + 5300);
  }

  return { crowdBase, crowdBody, crowdHead, confetti, confettiBase };
}

// Goals: white posts and a net box you can see the ball inside.
function buildGoal(netTex) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const halfW = GOAL_W / S / 2; // 7.5
  const depth = GOAL_DEPTH / S; // 3
  const height = 5;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, height, 10), postMat);
    post.position.set(0, height / 2, s * halfW);
    post.castShadow = true;
    g.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, GOAL_W / S, 10), postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0, height, 0);
  g.add(bar);
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const mkNet = (w, h, x, y, z, rx, ry) => {
    const t = netTex.clone();
    t.needsUpdate = true;
    t.repeat.set(w / 1.6, h / 1.6);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), netMat.clone());
    m.material.map = t;
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    g.add(m);
  };
  mkNet(depth, height, -depth / 2, height / 2, -halfW, 0, Math.PI / 2); // left side
  mkNet(depth, height, -depth / 2, height / 2, halfW, 0, Math.PI / 2); // right side
  mkNet(GOAL_W / S, depth, -depth / 2, height, 0, Math.PI / 2, 0); // roof
  mkNet(GOAL_W / S, height, -depth, height / 2, 0, 0, Math.PI / 2); // back
  return g;
}

// The stadium scoreboard: a big board on the north stand whose canvas
// texture is repainted only when the score or the clock second changes.
function buildScoreboard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1400; canvas.height = 176;
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  const group = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(37, 5.8, 0.8), new THREE.MeshStandardMaterial({ color: '#0b1526', roughness: 0.6 }));
  group.add(board);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(36, 5.2), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.z = 0.45;
  group.add(face);
  for (const px of [-14, 14]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 7, 8), new THREE.MeshStandardMaterial({ color: '#39465a' }));
    pole.position.set(px, -6, 0);
    group.add(pole);
  }
  group.position.set(0, 13.5, REAL_MODE ? -65 : -53);
  return { group, canvas, tex, lastKey: '' };
}

function paintScoreboard(sb, state) {
  const key = `${state.scoreHome}|${state.scoreAway}|${clockText(state)}|${state.phase}`;
  if (key === sb.lastKey) return;
  sb.lastKey = key;
  const g = sb.canvas.getContext('2d');
  g.fillStyle = '#0b1526'; g.fillRect(0, 0, 1400, 176);
  g.strokeStyle = '#ffd60a'; g.lineWidth = 5; g.strokeRect(5, 5, 1390, 166);
  g.textBaseline = 'middle';
  g.fillStyle = '#8fa8c8'; g.font = '700 26px Arial, sans-serif'; g.textAlign = 'center';
  g.fillText('POCKET PITCH STADIUM', 700, 32);
  if (state.phase === 'fulltime') {
    g.fillStyle = '#ffd60a'; g.font = '900 44px Arial, sans-serif'; g.textAlign = 'left';
    g.fillText('FULL TIME', 40, 118);
  } else {
    g.fillStyle = '#ffd60a'; g.font = '900 56px "Courier New", monospace'; g.textAlign = 'left';
    g.fillText(clockText(state), 40, 116);
  }
  g.fillStyle = '#ff6b6e'; g.font = '900 56px Arial, sans-serif'; g.textAlign = 'right';
  g.fillText('COMETS', 560, 116);
  g.fillStyle = '#ffffff'; g.font = '900 68px Arial, sans-serif'; g.textAlign = 'center';
  g.fillText(`${state.scoreHome} — ${state.scoreAway}`, 700, 118);
  g.fillStyle = '#6ea8ff'; g.font = '900 56px Arial, sans-serif'; g.textAlign = 'left';
  g.fillText('WAVES', 840, 116);
  sb.tex.needsUpdate = true;
}

// ------------------------------------------------------------- renderer ---
export function createRenderer3D(canvas) {
  if (typeof THREE === 'undefined') return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (e) {
    return null;
  }
  renderer.setSize(VIEW_W, VIEW_H, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const stage = canvas.parentElement;
  const hud = buildHud(stage);

  const scene = new THREE.Scene();
  // Near-black on purpose: with sRGB output the clear colour is lifted,
  // so the authored value sits well below the night navy it shows as.
  scene.background = new THREE.Color('#030509');
  scene.fog = new THREE.Fog(0x030509, REAL_MODE ? 240 : 190, REAL_MODE ? 460 : 340);

  // REAL 11 shoots through a longer lens (27°) than the pocket game
  // (44°): the narrow broadcast framing its sideline camera needs.
  const camera = new THREE.PerspectiveCamera(REAL_MODE ? 27 : 44, VIEW_W / VIEW_H, 0.5, 600);
  let camPos = null; // smoothed camera state; starts on target (deterministic stills)

  // Floodlit night: a cool hemisphere wash, one shadow-casting key light
  // angled like the north-east tower, and two warm points for the glow.
  scene.add(new THREE.HemisphereLight(0x8aa5d6, 0x16240f, 0.25));
  const key = new THREE.DirectionalLight(0xfff3d0, 1.0);
  key.position.set(45, 70, 25);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = REAL_MODE ? -92 : -80; key.shadow.camera.right = REAL_MODE ? 92 : 80;
  key.shadow.camera.top = REAL_MODE ? 66 : 60; key.shadow.camera.bottom = REAL_MODE ? -66 : -60;
  key.shadow.camera.far = 220;
  key.shadow.bias = -0.0004;
  scene.add(key);
  for (const px of REAL_MODE ? [-75, 75] : [-60, 60]) {
    const pt = new THREE.PointLight(0xffe9b0, 0.4, 190);
    pt.position.set(px, 26, REAL_MODE ? -50 : -38);
    scene.add(pt);
  }

  // The pitch itself.
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH.w / S, PITCH.h / S),
    new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.95 })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  const stadium = buildStadium(scene);
  const netTex = netTexture();
  // buildGoal's net extends toward local -x: the west goal uses it as
  // built, the east goal is turned around so its net points outward too.
  const goalL = buildGoal(netTex);
  goalL.position.set(wx(PITCH.x), 0, wz(GOAL_Y0 + GOAL_W / 2));
  scene.add(goalL);
  const goalR = buildGoal(netTex);
  goalR.position.set(wx(PITCH.x + PITCH.w), 0, wz(GOAL_Y0 + GOAL_W / 2));
  goalR.rotation.y = Math.PI;
  scene.add(goalR);
  const board = buildScoreboard();
  scene.add(board.group);

  // Players: one figure group (rotates with facing) plus one marker group
  // (stays upright) per man.
  const figures = new Map();
  const markers = new Map();
  // (built lazily on first render, once state.players exists)

  // The ball: a textured sphere; its shadow is the renderer's own, so
  // the higher it rises the further the shadow separates — real height.
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 20, 16),
    new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.45 })
  );
  ball.castShadow = true;
  scene.add(ball);

  // Pass target line + marker, flight trail, predicted arc: three lines
  // repositioned every frame from state, hidden when they have no story.
  // They are built from cylinders, not THREE.Line — a GL line is one
  // pixel wide whatever you ask for, and these cues have to survive
  // being shrunk to a thumbnail.
  function makeThickLine(color, opacity, radius) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
    const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    const segs = [];
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      group.add(m);
      segs.push(m);
    }
    group.visible = false;
    scene.add(group);
    return { group, segs, radius };
  }
  const targetLine = makeThickLine(0xffd60a, 0.9, 0.2);
  const trailLine = makeThickLine(0xffffff, 0.9, 0.24);
  const arcLine = makeThickLine(0xffffff, 0.9, 0.3);
  const targetDot = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: '#ffd60a' }));
  targetDot.rotation.x = -Math.PI / 2;
  targetDot.visible = false;
  scene.add(targetDot);

  // The press, made visible: an orange cone over the man hunting the
  // carrier, exactly the 2D rule (nearest outfield opponent, within 190).
  const pressCone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 4), new THREE.MeshBasicMaterial({ color: '#ff8c1a' }));
  pressCone.rotation.x = Math.PI;
  pressCone.visible = false;
  scene.add(pressCone);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let lastCelebrating = null;

  const _up = new THREE.Vector3(0, 1, 0);
  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vd = new THREE.Vector3();
  // Lay a thick line's cylinder segments along a polyline. With `dash`
  // set, each stretch is chopped into dashes first (the pass target and
  // the predicted arc keep their dotted read, just fatter).
  function setThickLine(L, pts, dash) {
    const segPts = [];
    if (pts.length >= 2) {
      const capped = pts.slice(0, 24);
      for (let i = 0; i + 1 < capped.length; i++) {
        const a = capped[i], b = capped[i + 1];
        if (!dash) { segPts.push([a, b]); continue; }
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const dashLen = 1.7, gapLen = 1.05;
        for (let t = 0; t < len; t += dashLen + gapLen) {
          const f1 = t / len, f2 = Math.min(1, (t + dashLen) / len);
          segPts.push([
            [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1, a[2] + (b[2] - a[2]) * f1],
            [a[0] + (b[0] - a[0]) * f2, a[1] + (b[1] - a[1]) * f2, a[2] + (b[2] - a[2]) * f2],
          ]);
        }
      }
    }
    const n = Math.min(segPts.length, L.segs.length);
    for (let i = 0; i < L.segs.length; i++) {
      const m = L.segs[i];
      if (i >= n) { m.visible = false; continue; }
      const [a, b] = segPts[i];
      _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]);
      _vd.subVectors(_vb, _va);
      const len = _vd.length();
      if (len < 0.01) { m.visible = false; continue; }
      m.position.copy(_va).add(_vb).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(_up, _vd.normalize());
      m.scale.set(L.radius, len, L.radius);
      m.visible = true;
    }
    L.group.visible = n > 0;
  }

  function syncCrowd(state) {
    // The cup-final still celebrates behind its panel too (shot 4):
    // the winning end leaps and the confetti is already in the air.
    const celebrating = state.phase === 'goal' || state.shotMode === '3' || state.shotMode === '4';
    const scorer = state.goalScorer === 'away' ? 'away' : 'home';
    const goalEast = scorer === 'home';
    const t = state.now;
    if (celebrating !== lastCelebrating) {
      lastCelebrating = celebrating;
      for (let i = 0; i < stadium.crowdBase.length; i++) {
        const inZone = (stadium.crowdBase[i].side > 0) === goalEast;
        if (celebrating && inZone) stadium.crowdBody.setColorAt(i, tmpColor.set(KIT3D[scorer].color));
        else stadium.crowdBody.setColorAt(i, tmpColor.set(paletteAt(i)));
      }
      if (stadium.crowdBody.instanceColor) stadium.crowdBody.instanceColor.needsUpdate = true;
      stadium.confetti.visible = celebrating;
    }
    for (let i = 0; i < stadium.crowdBase.length; i++) {
      const b = stadium.crowdBase[i];
      const inZone = (b.side > 0) === goalEast;
      let lift = Math.abs(Math.sin(t * 2.2 + crowdHash(i + 55) * 6.28)) * 0.06; // idle sway
      // The celebration leap runs as a wave around the bowl: the
      // phase carries the seat's own position, so the bounce rolls
      // from seat to seat instead of the whole stand jumping as one.
      const wob = t * 9 + crowdHash(i + 900) * 3 + b.x * 0.22 + b.z * 0.18;
      if (celebrating) lift = inZone
        ? 0.25 + Math.abs(Math.sin(wob)) * 0.55
        : Math.abs(Math.sin(wob)) * 0.28;
      dummy.position.set(b.x, b.y + lift, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stadium.crowdBody.setMatrixAt(i, dummy.matrix);
      dummy.position.y += 0.68;
      dummy.updateMatrix();
      stadium.crowdHead.setMatrixAt(i, dummy.matrix);
    }
    stadium.crowdBody.instanceMatrix.needsUpdate = true;
    stadium.crowdHead.instanceMatrix.needsUpdate = true;
    if (celebrating) {
      // The confetti rains for the length of the celebration: each
      // fleck falls at its own hashed pace and sways on the way
      // down. The fall runs off the phase clock, so live play
      // watches it pour, and a staged still (phaseT pinned) catches
      // the same flecks mid-air in the same places every render.
      const et = state.phaseT;
      const pos = stadium.confetti.geometry.attributes.position;
      const cb = stadium.confettiBase;
      for (let k = 0; k < cb.seed.length; k++) {
        const fall = (cb.seed[k] * 15 * 0.35 + et * (3.8 + cb.pace[k] * 3.6)) % 15;
        pos.array[k * 3] = cb.x[k] + Math.sin(et * 2.4 + cb.pace[k] * 6.28) * 0.9;
        pos.array[k * 3 + 1] = 17.5 - fall;
        pos.array[k * 3 + 2] = cb.z[k];
      }
      pos.needsUpdate = true;
    }
  }
  function paletteAt(i) {
    const h = crowdHash(i + 900);
    return h < 0.4 ? '#ff1f26' : h < 0.75 ? '#f2f2f2' : '#0a4bd6';
  }

  function syncFigure(p, state) {
    let f = figures.get(p.id);
    if (!f) {
      f = buildFigure(p);
      // REAL 11's men are a touch smaller against the real pitch:
      // the distance, not the size of the men, is what reads as space.
      f.group.scale.setScalar(REAL_MODE ? 1.35 : 1.5); // players are the subject, not the stadium
      figures.set(p.id, f);
      scene.add(f.group);
      const m = buildMarkers(p);
      markers.set(p.id, m);
      scene.add(m.group);
    }
    const m = markers.get(p.id);
    const speed = Math.hypot(p.vx, p.vy);
    const swing = speed > 25 ? Math.sin(p.runPhase || 0) : 0;
    let legA = swing * 0.55, legB = -swing * 0.55;
    let armA = -swing * 0.38, armB = swing * 0.38;
    let bodyPitch = 0;
    let liftY = Math.abs(Math.sin(p.runPhase || 0)) * (speed > 25 ? 0.09 : 0);
    // Body poses: a tackle's slide or lunge, a keeper's dive — set by
    // the game itself (ball.js / ai.js) as well as by the staged
    // scenes. The whole figure pitches and drops as one body, limbs
    // set to match.
    if (p.pose === 'dive') {
      // Horizontal, head first toward the ball, both gloves reaching.
      bodyPitch = -1.35; liftY = 0.3;
      legA = 0.25; legB = -0.35;
      armA = 2.6; armB = 2.35;
    } else if (p.pose === 'slide') {
      // Low and stretched out, the leading leg extended to poke the ball.
      bodyPitch = -1.15; liftY = -0.6;
      legA = 1.3; legB = -0.55;
      armA = -0.6; armB = -0.35;
    } else if (p.pose === 'lunge') {
      // Leaning in with the legs split wide, one arm reaching across.
      bodyPitch = -0.5; liftY = -0.15;
      legA = 0.95; legB = -0.85;
      armA = 1.25; armB = 0.35;
    }
    f.group.position.set(wx(p.x), liftY, wz(p.y));
    f.group.rotation.y = -p.dir;
    f.group.rotation.z = bodyPitch;
    f.legs[0].rotation.z = legA;
    f.legs[1].rotation.z = legB;
    f.arms[0].rotation.z = armA;
    f.arms[1].rotation.z = armB;
    f.kitMat.color.set(p.stamina <= 1 ? KIT3D[p.team].dark : KIT3D[p.team].color); // exhausted: the kit sinks
    m.group.position.set(wx(p.x), 0, wz(p.y));
    m.ring.visible = !!p.controlled;
    m.tri.visible = !!p.controlled;
    if (p.controlled) m.tri.position.y = 7.1 + Math.sin(state.now * 5) * 0.2;
    const frac = Math.max(0, p.stamina / 100);
    m.barFg.scale.x = Math.max(0.001, frac);
    m.barFg.position.x = -(1 - frac) * 1.1;
    // Pre-convert so the authored hex survives the sRGB output pass
    // instead of washing out to a pale tint (see buildMarkers).
    m.barFg.material.color.set(p.stamina > 50 ? '#37d67a' : p.stamina >= 25 ? '#ffd60a' : '#ff5a3c').convertSRGBToLinear();
    // A posed body (slide / dive / lunge) is on the ground; a bar floating
    // upright over it reads as debris, so posed men show no bar at all.
    m.bar.visible = !p.pose;
    // The bar is a world-sized plane, so in the close cover camera the
    // nearest men's bars ballooned until they read as floating planks.
    // Shrink the bar as its man nears the camera, capping its screen
    // size at roughly what it is from the broadcast camera (~85 units).
    const camD = camera.position.distanceTo(m.group.position);
    m.bar.scale.setScalar(Math.max(0.55, Math.min(1, camD / 85)));
  }

  function syncBall(state) {
    const b = state.ball;
    ball.position.set(wx(b.x), 0.9 + b.z / S, wz(b.y));
    ball.rotation.z -= Math.hypot(b.vx, b.vy) * 0.002;
    ball.rotation.x += b.vy * 0.0004;
    // Pass target line.
    if (b.targetLine && b.targetLineT > 0) {
      setThickLine(targetLine, [
        [wx(b.targetLine.x1), 0.3, wz(b.targetLine.y1)],
        [wx(b.targetLine.x2), 0.3, wz(b.targetLine.y2)],
      ], true);
      targetDot.position.set(wx(b.targetLine.x2), 0.1, wz(b.targetLine.y2));
      targetDot.visible = true;
    } else {
      setThickLine(targetLine, []);
      targetDot.visible = false;
    }
    // Flight trail: the ball's real {x, y, z} history, raised by z —
    // the trail floats with the ball instead of smearing on the turf.
    if (b.trail.length > 1) {
      setThickLine(trailLine, b.trail.map((pt) => [wx(pt.x), 0.35 + pt.z / S, wz(pt.y)]), false);
    } else setThickLine(trailLine, []);
    // Predicted arc: the rest of the flight while airborne, or the shot
    // that would happen on release while Space is charging.
    let predict = null;
    if (b.z > 0.5 || b.vz > 0) predict = { vx: b.vx, vy: b.vy, vz: b.vz, z: b.z };
    else if (state.powerCharge > 0.05 && b.owner) {
      const o = b.owner;
      const goalX = o.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
      const aimY = shotAimY(state, o); // the same aim the shot itself will use (ball.js)
      const dx = goalX - b.x, dy = aimY - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const pw = 0.45 + state.powerCharge * 0.55;
      predict = { vx: (dx / d) * SHOT_SPEED * pw, vy: (dy / d) * SHOT_SPEED * pw, vz: 260 * pw, z: 0 };
    }
    if (predict) {
      let { vx, vy, vz, z } = predict;
      let px = b.x, py = b.y;
      const pts = [[wx(px), 0.9 + z / S, wz(py)]];
      for (let k = 0; k < 16; k++) {
        const sp = Math.hypot(vx, vy);
        if (sp > 0) { const ns = Math.max(0, sp - 300 * 0.05); vx *= ns / sp; vy *= ns / sp; }
        vz -= 900 * 0.05;
        px += vx * 0.05; py += vy * 0.05; z += vz * 0.05;
        if (z <= 0) { pts.push([wx(px), 0.9, wz(py)]); break; }
        pts.push([wx(px), 0.9 + z / S, wz(py)]);
      }
      setThickLine(arcLine, pts, true);
    } else setThickLine(arcLine, []);
    // Press marker.
    const owner = b.owner;
    let presser = null, bd = Infinity;
    if (owner) {
      for (const p of state.players) {
        if (p.team === owner.team || p.role === 'GK') continue;
        const d = Math.hypot(p.x - owner.x, p.y - owner.y);
        if (d < bd) { bd = d; presser = p; }
      }
    }
    if (presser && bd <= 190) {
      pressCone.visible = true;
      pressCone.position.set(wx(presser.x), 6.8 + Math.sin(state.now * 6) * 0.2, wz(presser.y));
    } else pressCone.visible = false;
  }

  function syncHud(state) {
    hud.nums.textContent = `${state.scoreHome} — ${state.scoreAway}`;
    // The bug's clock segment: the running clock (blinking red in the
    // last minute), and FULL TIME once the whistle has gone.
    const ft = state.phase === 'fulltime';
    const lowTime = MATCH_SECONDS - state.time <= LAST_MINUTE_WARN && !ft;
    const blink = lowTime && Math.floor(state.now * 2.5) % 2 === 0;
    hud.clock.textContent = ft ? 'FULL TIME' : clockText(state);
    hud.clock.classList.toggle('ftime', ft); // not 'ft': that class is the overlay's own
    hud.clock.style.color = blink ? '#e53238' : '#101f3c';
    // GOAL banner: it springs in — an ease-out-back scale that
    // overshoots a touch as it drops the last pixels home, settled
    // by half a second, the scorer's name fading in a beat behind
    // it. phaseT is the clock, so a staged still (phaseT pinned
    // past the entrance) shows the banner at rest.
    if (state.phase === 'goal') {
      const p = Math.min(1, state.phaseT / 0.45);
      const c1 = 1.70158, c3 = c1 + 1;
      const spring = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
      const dropIn = 1 - Math.pow(1 - p, 3);
      hud.goal.style.display = 'block';
      hud.goal.style.transform = `translateY(${-(1 - dropIn) * 26}px) scale(${spring})`;
      hud.goalSub.style.opacity = String(Math.min(1, Math.max(0, (state.phaseT - 0.18) / 0.3)));
      // Slim banner: GOAL! and the scorer's name. The figures live in
      // the broadcast ticker now (match.js files it) — printing them
      // here too was the same facts twice on one frame.
      const scorer = goalScorerText(state);
      hud.goalSub.textContent = scorer
        ? `${scorer} — ${state.goalScorer === 'home' ? 'COMETS' : 'WAVES'}`
        : (state.goalScorer === 'home' ? 'COMETS score!' : 'WAVES score!');
      hud.goalScorer.textContent = '';
    } else hud.goal.style.display = 'none';
    // Restart notice.
    if (state.restartNoticeT > 0 && state.phase === 'play') {
      hud.notice.style.display = 'block';
      hud.notice.textContent = state.restartNotice;
    } else hud.notice.style.display = 'none';
    // The controls strip belongs to play — not to the full-time panel,
    // and not to the staged stills either.
    hud.help.style.display = state.phase === 'play' && !state.shotMode ? 'block' : 'none';
    // Power gauge: a fixed HUD bar at the bottom centre of the screen —
    // it fills while Space charges and lingers a beat after the shot.
    // (It used to be projected over the shooter, where it read as a red
    // rectangle floating on the grass.)
    let gauge = null;
    if (state.phase === 'play' && state.powerCharge > 0.05) gauge = state.powerCharge;
    else if (state.shotGaugeT > 0) gauge = state.shotGaugePower;
    if (gauge !== null) {
      hud.gauge.style.display = 'block';
      hud.gaugeFill.style.width = `${gauge * 100}%`;
      hud.gaugeFill.style.background = gauge > 0.75 ? '#ff5a3c' : '#ffd60a';
    } else hud.gauge.style.display = 'none';
    // FULL TIME panel.
    if (state.phase === 'fulltime') {
      hud.ft.style.display = 'block';
      hud.ftScore.textContent = `${TEAMS.home.name} ${state.scoreHome} — ${state.scoreAway} ${TEAMS.away.name}`;
      const poss = possessionPct(state);
      // The winner banner wears the winner's colour (a draw keeps
      // the slate), and the scorer list under it is the match's own
      // goal log, formatted by match.js so this panel and the 2D
      // one print the identical line.
      const homeWon = state.scoreHome > state.scoreAway;
      const awayWon = state.scoreAway > state.scoreHome;
      hud.ftWinner.textContent = homeWon ? 'COMETS WIN!' : awayWon ? 'WAVES WIN!' : 'A DRAW';
      hud.ftWinner.style.background = homeWon ? TEAMS.home.color : awayWon ? TEAMS.away.color : '#54677f';
      hud.ftScorers.textContent = goalLogText(state);
      hud.ftPossH.style.width = `${poss}%`;
      hud.ftPossA.style.width = `${100 - poss}%`;
      hud.ftPossH.textContent = `${poss}%`;
      hud.ftPossA.textContent = `${100 - poss}%`;
      // The computed depth (ratings.js): team xG, the player of the
      // match and both teams' ratings rows — rebuilt only when the
      // record behind them changes, which at full time is once.
      const R = computeRatings(state);
      const rKey = [state.scoreHome, state.scoreAway,
        state.stats.passAttHome, state.stats.passOkHome, state.stats.tackHome,
        R.potm ? R.potm.ratingText : '', R.xgHomeText, R.xgAwayText].join('|');
      if (rKey !== syncHud._ftKey) {
        syncHud._ftKey = rKey;
        const xgTotal = R.xgHome + R.xgAway;
        const xgShare = xgTotal > 0 ? (R.xgHome / xgTotal) * 100 : 50;
        hud.ftXgH.textContent = R.xgHomeText;
        hud.ftXgA.textContent = R.xgAwayText;
        hud.ftXgBarH.style.width = `${xgShare}%`;
        hud.ftXgBarA.style.width = `${100 - xgShare}%`;
        if (R.potm) {
          hud.ftPotm.style.display = 'flex';
          hud.ftPotmName.textContent = R.potm.name;
          hud.ftPotmCite.textContent = R.potm.cite || '';
          hud.ftPotmRate.textContent = R.potm.ratingText;
        } else hud.ftPotm.style.display = 'none';
        hud.ftRatings.style.display = 'flex';
        const head = (team) =>
          `${crestSVG(team, 22)}${team === 'home' ? 'COMETS' : 'WAVES'}`;
        const rowHtml = (row, i) =>
          `<div class="rrow${i === 0 ? ' first' : ''}${row.potm ? ' best' : ''}">` +
          `<span class="rr" style="color:${ratingColorLight(row.rating)}">${row.ratingText}</span>` +
          `<span class="rn"${row.potm ? ' style="color:#e53238"' : ''}>${row.name}</span>` +
          `<span class="rt">${row.engine ? `${row.tag} · ENGINE` : row.tag}</span>` +
          `<span class="rm">${row.micro}</span></div>`;
        hud.ftHeadH.innerHTML = head('home');
        hud.ftHeadA.innerHTML = head('away');
        hud.ftRowsH.innerHTML = R.home.map(rowHtml).join('');
        hud.ftRowsA.innerHTML = R.away.map(rowHtml).join('');
      }
      // The cup run belongs to the staged full-time still: the panel
      // grows upward to fit it, and only for that scene. The Play
      // Again button rides below the grown panel there.
      const cup = state.shotMode === '4';
      hud.ftPanel.classList.toggle('withcup', cup);
      hud.ftPanel.classList.toggle('real', REAL_MODE);
      hud.ftCup.style.display = cup ? 'flex' : 'none';
      hud.ftAgain.style.top = cup ? '695px' : '';
    } else hud.ft.style.display = 'none';
  }

  function renderFrame(state) {
    // The camera is placed BEFORE the figures sync: the stamina bars
    // size themselves against the camera distance (syncFigure), so
    // they need this frame's camera, not last frame's.
    // Staged stills get cameras of their own: the cover sits back far
    // enough to hold the whole move — the passer, the travelling ball
    // and the runner in behind, with the goal waiting at the frame's
    // right edge — the tactics still hangs high over the whole pitch
    // so the shape reads, and the goal still parks behind the goal
    // line, on the net, so the ball crossing it is the picture. Live
    // play uses the broadcast camera in the else branch.
    const shotCam = state.shotMode === '1'
      ? { pos: [4, 24, 49], look: [37, 0, -2] }
      : state.shotMode === '2'
        ? { pos: [0, 104, 60], look: [0, 0, -2] }
        : state.shotMode === '3'
          ? { pos: [40, 15, 30], look: [61, 1.5, -1] }
          : null;
    if (shotCam) {
      camera.position.set(shotCam.pos[0], shotCam.pos[1], shotCam.pos[2]);
      camera.lookAt(shotCam.look[0], shotCam.look[1], shotCam.look[2]);
    } else if (REAL_MODE) {
      // REAL 11's broadcast camera: the main-stand view the console
      // games made the default — high over the long side, a long 27°
      // lens, and a smooth horizontal pan that tracks the ball. From
      // 55 up and 125 back, both touchlines and their boards sit
      // inside the frame with the far goal in view at kick-off, the
      // centre line spans roughly two thirds of the pitch's length,
      // and at full pan the ball's goal rides toward the frame's
      // edge, the way the televised picture holds it. It does not
      // push in at the goals: the framing is the same at both ends,
      // which is what makes it feel televised rather than directed.
      // The men are small against the grass from up here — that
      // distance is the spaciousness. Screen-up stays -y, as
      // everywhere.
      const bx = wx(state.ball.x), bz = wz(state.ball.y);
      const lookX = Math.max(-42, Math.min(42, bx));
      const lookZ = Math.max(-10, Math.min(10, bz * 0.35));
      const targetPos = { x: lookX, y: 55, z: 125 };
      if (!camPos) camPos = { ...targetPos };
      camPos.x += (targetPos.x - camPos.x) * 0.05;
      camPos.y += (targetPos.y - camPos.y) * 0.05;
      camPos.z += (targetPos.z - camPos.z) * 0.05;
      camera.position.set(camPos.x, camPos.y, camPos.z);
      camera.lookAt(camPos.x, 0, lookZ);
    } else {
      // Broadcast camera: lower and closer than a full-stadium postcard,
      // so the players fill the frame. It pans with the ball and pushes
      // in as the ball nears either goal — the attack is the story — but
      // never enough to turn the controls around: screen-up stays -y.
      const bx = wx(state.ball.x), bz = wz(state.ball.y);
      const tx = Math.max(-14, Math.min(14, bx * 0.38));
      const tz = Math.max(-6, Math.min(6, bz * 0.35));
      const zoom = 1 - 0.13 * Math.min(1, Math.abs(bx) / 61);
      const targetPos = { x: tx, y: 64 * zoom, z: tz - 6 + 85 * zoom };
      if (!camPos) camPos = { ...targetPos };
      camPos.x += (targetPos.x - camPos.x) * 0.06;
      camPos.y += (targetPos.y - camPos.y) * 0.06;
      camPos.z += (targetPos.z - camPos.z) * 0.06;
      camera.position.set(camPos.x, camPos.y, camPos.z);
      camera.lookAt(tx, 0, tz - 6);
    }
    for (const p of state.players) syncFigure(p, state);
    syncBall(state);
    syncCrowd(state);
    paintScoreboard(board, state);
    renderer.render(scene, camera);
    syncHud(state);
  }

  return { render: renderFrame };
}
