// The UI design system: one visual language for every screen the
// game puts words on — the title card, the pause menu, the full-time
// panel, the score bug, the ticker, the telemetry strip and the
// radar frame. Modelled on the modern football-game menus: flat
// white panels on a dark slate bar, ink-navy type in a heavy sans,
// the home red as the single accent and the away blue as its
// counterweight, corners kept nearly square and borders hairline.
//
// The DOM overlays read the language from the CSS variables and the
// shared classes installed here (injectTheme); the 2D canvas reads
// the same values from the UI table and draws its crests with
// drawCrest. One file owns the look so the screens cannot drift
// apart again — before this, every overlay invented its own navy,
// its own gold and its own corner radius.
import { FORMATIONS, FORM_LABEL, PLAYER_NAMES, TEAMS } from './config.js';

// The palette as plain values, for the canvas renderer and for any
// JS that needs a colour string (the CSS below carries the same
// figures as variables for the DOM overlays).
export const UI = {
  panel: '#f7f8fa', // panel ground: white, a breath off pure
  panelAlt: '#eceff3', // recessed panel / diagram ground line
  pitchDiagram: '#dde6ec', // the formation diagram's pale pitch
  ink: '#101f3c', // primary text: a deep navy, never pure black
  ink2: '#43536e', // secondary text
  ink3: '#7c8aa0', // labels and captions
  line: '#d4dae2', // hairline borders on white
  topbar: '#2c3947', // the dark slate bar over the title / pause
  topbarInk: '#aeb9c6', // small print on the slate bar
  accent: '#e53238', // the home red, the one accent
  accentDark: '#c2242b',
  blue: '#2b6fe0', // the away blue, the counterweight
  gold: '#b8860b', // ratings gold, darkened to read on white
  radius: 3,
};

// The two crests, drawn once and reused everywhere a badge fits:
// a shield in the team's colour, the Comets' falling star over
// their short tag, the Waves' two wave lines over theirs. Inline
// SVG so the DOM overlays can drop them at any size; drawCrest
// below paints the same shields on the 2D canvas.
export function crestSVG(team, height = 44) {
  const t = TEAMS[team];
  const glyph = team === 'home'
    ? `<circle cx="41" cy="21" r="4.6" fill="#ffffff"/>
       <path d="M37.5 25 L21 42" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round"/>
       <path d="M41 27 L29 43" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.75"/>`
    : `<path d="M15 24 q5.5 -6 11 0 t11 0 t11 0" stroke="#ffffff" stroke-width="3.2" fill="none" stroke-linecap="round"/>
       <path d="M15 34 q5.5 -6 11 0 t11 0 t11 0" stroke="#ffffff" stroke-width="3.2" fill="none" stroke-linecap="round" opacity="0.75"/>`;
  return `<svg width="${Math.round(height * 0.92)}" height="${height}" viewBox="0 0 64 68" aria-hidden="true">` +
    `<path d="M32 3 L59 10 V33 C59 49 48 59 32 65 C16 59 5 49 5 33 V10 Z" fill="${t.color}" stroke="rgba(6,10,18,0.35)" stroke-width="2"/>` +
    glyph +
    `<text x="32" y="60" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="10.5" fill="#ffffff">${t.short}</text></svg>`;
}

// The same shield on the 2D canvas: the outline and the glyph,
// scaled into the box given. Text is left off — at bug size the
// letterforms dissolve, and the colour plus glyph already say
// which side it is.
export function drawCrest(ctx, team, x, y, w, h) {
  const t = TEAMS[team];
  const sx = w / 64, sy = h / 68;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.beginPath();
  ctx.moveTo(32, 3); ctx.lineTo(59, 10); ctx.lineTo(59, 33);
  ctx.bezierCurveTo(59, 49, 48, 59, 32, 65);
  ctx.bezierCurveTo(16, 59, 5, 49, 5, 33);
  ctx.lineTo(5, 10); ctx.closePath();
  ctx.fillStyle = t.color; ctx.fill();
  ctx.strokeStyle = 'rgba(6,10,18,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineCap = 'round';
  if (team === 'home') {
    ctx.beginPath(); ctx.arc(41, 21, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(37.5, 25); ctx.lineTo(21, 42); ctx.stroke();
    ctx.lineWidth = 2.2; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.moveTo(41, 27); ctx.lineTo(29, 43); ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    ctx.lineWidth = 3.2;
    for (const [wy, op] of [[24, 1], [34, 0.75]]) {
      ctx.globalAlpha = op;
      ctx.beginPath();
      ctx.moveTo(15, wy);
      for (let i = 0; i < 3; i++) {
        ctx.quadraticCurveTo(20.5 + i * 11, wy - 6, 26 + i * 11, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// The shared stylesheet: variables on the stage (every overlay is
// its child) plus the components the title card and the pause menu
// are both built from — the slate top bar, the white panel, the
// formation diagram and the menu tiles — so the two screens are
// the same design by construction, not by copy-editing.
export function injectTheme(stage) {
  if (stage.querySelector('#ui-theme')) return;
  const style = document.createElement('style');
  style.id = 'ui-theme';
  style.textContent = `
    #stage {
      --ui-panel:${UI.panel}; --ui-panel-alt:${UI.panelAlt}; --ui-pitch:${UI.pitchDiagram};
      --ui-ink:${UI.ink}; --ui-ink2:${UI.ink2}; --ui-ink3:${UI.ink3}; --ui-line:${UI.line};
      --ui-topbar:${UI.topbar}; --ui-topbar-ink:${UI.topbarInk};
      --ui-accent:${UI.accent}; --ui-accent-dark:${UI.accentDark}; --ui-blue:${UI.blue};
      --ui-radius:${UI.radius}px;
      --ui-shadow:0 8px 28px rgba(6,12,24,0.35);
      --ui-font:Arial, Helvetica, sans-serif;
    }
    .ui-topbar { display:flex; align-items:center; gap:16px; padding:10px 20px;
      background:var(--ui-topbar); color:#fff; font-family:var(--ui-font); }
    .ui-topbar .tb-mid { flex:1; text-align:center; min-width:0; }
    .ui-topbar .tb-small { font-weight:700; font-size:11px; letter-spacing:2.5px; color:var(--ui-topbar-ink);
      white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .ui-topbar .tb-big { margin-top:2px; font-weight:900; font-size:23px; letter-spacing:1px; white-space:nowrap; }
    .ui-topbar .tb-big .dim { color:var(--ui-topbar-ink); font-weight:700; }
    .ui-panel { background:var(--ui-panel); border:1px solid var(--ui-line); border-radius:var(--ui-radius);
      box-shadow:var(--ui-shadow); color:var(--ui-ink); font-family:var(--ui-font); }
    .ui-form { padding:14px 16px 12px; }
    .ui-form .f-head { display:flex; align-items:baseline; gap:10px; }
    .ui-form .f-team { font-weight:900; font-size:22px; letter-spacing:0.5px; }
    .ui-form .f-shape { font-weight:700; font-size:14px; color:var(--ui-ink3); letter-spacing:1px; }
    .ui-form .f-pitch { position:relative; margin-top:10px; height:236px; background:var(--ui-pitch);
      border:1px solid var(--ui-line); border-radius:2px; overflow:hidden; }
    .ui-form .f-pitch .ln { position:absolute; border:2px solid rgba(255,255,255,0.95); }
    .ui-form .f-pitch .outer { inset:9px; }
    .ui-form .f-pitch .half { left:50%; top:9px; bottom:9px; border:none; border-left:2px solid rgba(255,255,255,0.95); }
    .ui-form .f-pitch .circ { left:50%; top:50%; width:74px; height:74px; margin:-37px 0 0 -37px; border-radius:50%; }
    .ui-form .f-pitch .boxl { left:9px; top:50%; width:52px; height:118px; margin-top:-59px; }
    .ui-form .f-pitch .boxr { right:9px; top:50%; width:52px; height:118px; margin-top:-59px; }
    .ui-form .man { position:absolute; width:0; height:0; }
    .ui-form .man .dot { position:absolute; left:-13px; top:-13px; width:26px; height:26px; border-radius:50%;
      display:flex; align-items:center; justify-content:center; color:#fff;
      font-weight:900; font-size:11px; border:2px solid rgba(255,255,255,0.9);
      box-shadow:0 1px 4px rgba(6,12,24,0.35); }
    .ui-form .man .nm { position:absolute; left:-30px; top:15px; width:60px; text-align:center;
      font-weight:700; font-size:9px; letter-spacing:0.4px; color:var(--ui-ink2);
      text-transform:uppercase; white-space:nowrap; overflow:hidden; }
    .ui-tiles { display:grid; grid-template-columns:1fr 1fr; gap:10px; font-family:var(--ui-font); }
    .ui-tile { pointer-events:auto; cursor:pointer; text-align:left; border:1px solid var(--ui-line);
      border-radius:var(--ui-radius); background:var(--ui-panel); color:var(--ui-ink);
      padding:14px 18px; font-family:var(--ui-font); box-shadow:0 3px 12px rgba(6,12,24,0.25); }
    .ui-tile .t-lab { font-weight:900; font-size:19px; letter-spacing:0.6px; text-transform:uppercase; line-height:1.15; }
    .ui-tile .t-sub { margin-top:3px; font-weight:700; font-size:11.5px; letter-spacing:1px; color:var(--ui-ink3); text-transform:uppercase; }
    .ui-tile.hero { background:var(--ui-accent); border-color:var(--ui-accent-dark); color:#fff; }
    .ui-tile.hero .t-sub { color:rgba(255,255,255,0.85); }
    .ui-tile.on { box-shadow:inset 0 0 0 2px var(--ui-accent), 0 3px 12px rgba(6,12,24,0.25); }
    .ui-tile.on .t-lab { color:var(--ui-accent); }
    .ui-tile.hero.on { box-shadow:0 3px 12px rgba(6,12,24,0.25); }
    .ui-tile.hero.on .t-lab { color:#fff; }
    .ui-tile.static { cursor:default; }
  `;
  stage.appendChild(style);
}

// The formation diagram panel: a team's name and shape over a pale
// mini-pitch with every man's shirt marker on his formation spot —
// the picture the football games open their menus with. Shared by
// the title card (the home side, in detail) and the pause menu.
// Spots are the config table's own fractions, so the diagram is the
// shape the team actually takes: the title card already changed
// with the mode, and this panel follows for free.
export function formationPanelHTML(team) {
  const t = TEAMS[team];
  const men = FORMATIONS[team].map((s) => {
    const name = PLAYER_NAMES[team][s.num] || '';
    return `<div class="man" style="left:${(s.fx * 100).toFixed(1)}%;top:${(s.fy * 100).toFixed(1)}%">` +
      `<span class="dot" style="background:${t.color}">${s.num}</span>` +
      `<span class="nm">${name}</span></div>`;
  }).join('');
  return `<div class="ui-panel ui-form">
    <div class="f-head"><span class="f-team" style="color:${t.color}">${team === 'home' ? 'CRIMSON' : 'AZURE'} ${t.name}</span>` +
    `<span class="f-shape">${FORM_LABEL[team]}</span></div>
    <div class="f-pitch"><div class="ln outer"></div><div class="ln half"></div><div class="ln circ"></div>` +
    `<div class="ln boxl"></div><div class="ln boxr"></div>${men}</div></div>`;
}
