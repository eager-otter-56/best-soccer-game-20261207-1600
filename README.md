[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/eager-otter-56/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/eager-otter-56/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Pocket Pitch: 3-Minute Cup

A 7-a-side soccer game in a floodlit 3D night stadium (with a top-down 2D
view one flag away) that runs entirely in the browser — no build step, no
network, just the static files under `game/`. One match, three minutes,
first to brag: build up through midfield, sprint until your legs go,
and put it past a keeper who actually dives.

- **Home (red) vs Away (blue)**, 3-2-1 formations: GK, three DF, two MF, FW.
- A broadcast pre-match title card — the fixture, both 3-2-1s and the
  key men — waits for a click or Enter before kick-off.
- A real match clock: 3:00 down to FULL TIME, with an end screen that
  straps the winner in his own colour over the score, lists every
  scorer in order, draws possession as a two-colour bar, and offers a
  Play Again button when it ends. The end screen also rates every
  player from the match's own per-player record — goals weighted by
  the quality of the chance, assists, key passes, passing against a
  par, tackles, a keeper's saves priced by the xG they prevented —
  names a player of the match with the evidence under his name, and
  totals each side's xG on a two-colour bar. No figure is typed in:
  the same function rates a live match and the staged still.
- Televised like it matters: a TV-style score bug and LIVE pill, a match
  momentum strip plotted from the real possession flow, a lower-third
  ticker for kick-offs, goals and big saves, a live position radar, a
  telemetry strip along the bottom printing the match's running counts
  (each side's pass completion, presses won and shots, and the ball
  carrier's stamina — every figure counted by the game as it plays),
  and a goal banner that names the scorer — the shot speed, xG and the
  assist ride in the ticker under it.
- Passing with a visible target line and lead passes, rising shots with a
  dotted flight trail and a separating shadow, per-player stamina that fades
  your sprint and dims your shirt, tackles, keeper dives and punts, throw-ins
  and kick-offs, and a crowd that jumps when the ball crosses the line.

## One design language, everywhere

Every screen speaks the same visual language, defined once in
`game/src/theme.js`: white panels with hairline borders, deep-navy
type, one red accent, and hand-drawn club crests for both sides (a
shooting star for the Comets, a wave for the Waves) that recur on the
score bug, the title card, the pause menu and the full-time panel.
The title card is laid out like a televised match centre — a fixture
bar up top, a formation diagram of your side on a miniature pitch
(shirt markers with numbers and names, switching between the 3-2-1
and the 4-3-3 with the mode), and big menu tiles on the right.
Press **Esc** or **P** mid-match and the game freezes behind a pause
menu in the same layout: your formation on the left, tiles to resume,
restart, switch renderer or quit to the title on the right. The goal
celebration got its theatre too — confetti that actually falls and
tumbles, a bounce that travels through the scoring end's crowd like
a wave, and a scorer's banner that springs in while the lower-third
ticker slides up under it. The score bug itself is the rectangular
broadcast kind: clock block, red block, score block, blue block,
crests at both ends.

## Two games: POCKET 7v7 and REAL 11

The title card offers two matches. **POCKET** is the cup above:
7-a-side, 3-2-1, three minutes. **REAL 11** is the same game grown to
real proportions — eleven a side (the Comets in a 4-3-3, the Waves in
a 4-4-2, full squads of named men), four minutes, on a pitch laid out
at the real 105m × 68m ratio with the laws' own markings (16.5m
penalty areas, 11m penalty spots, a 9.15m centre circle, a true
7.32m goal). Everything televised still runs — radar with all 22 men,
telemetry, momentum, the full-time ratings over eleven rows a side —
and in the 3D view the camera becomes the broadcast one: low on the
long-side stand, a long lens, panning smoothly with the ball so only
part of the pitch is ever in frame, the way the console games show it.
In REAL 11 the 2D view stays a full-pitch overhead — treat it as the
tactics screen. Pick the game on the title card, or directly with
`?mode=real`.

## Rendering: a 3D night stadium (and the 2D view)

The game state is drawn by one of two renderers — the logic never knows
which. The default is `game/src/render3d.js`: a floodlit night stadium
built with Three.js (vendored as `game/vendor/three.min.js`, loaded
locally — the game still makes no network requests). A broadcast camera
sits high behind the south stand and leans gently toward the ball; the
players are little three-dimensional footballers (shirt, shorts, swinging
legs and arms, a hair-capped head, white gloves for the keeper) whose
legs cycle on the same `runPhase` the physics integrates. The ball's
height is real height here, so a rising shot lifts off the turf and its
shadow separates underneath it. Around the pitch: tiered stands with an
instanced crowd that turns the scorer's colour and leaps at the end a
goal goes in, glowing ad boards, floodlight towers, and a stadium
scoreboard — while the score, clock, GOAL! banner and FULL TIME panel
stay in a DOM overlay so they are always crisp.

The original top-down 2D canvas view (`game/src/render.js`) is still
there: open the game with `?renderer=2d` to use it, and if WebGL is
unavailable the game falls back to it automatically. Screenshot scenes
(`?shot=1` … `?shot=4`) render in whichever view is active; the entry's
screenshots are the 3D ones.

## Tactics

Both teams — the CPU side and your own off-ball teammates — play from the
same tactical system in `game/src/tactics.js`. `ai.js` only decides what
the man on the ball does (dribble, pass, shoot, tackle) and what the
keeper does; everything about where the other twelve players stand and
run lives in `tactics.js`.

- **Formation & team shape.** A 3-2-1 (GK, three DF on one line, a
  double MF pivot, an FW) whose anchors slide sideways with the ball as one block.
  With the ball the block steps up and stretches wide; without it the
  block drops toward its own goal and squeezes compact, the back line
  moving level and never stepping past the ball, the forward dropping
  to the edge of the block instead of standing stranded upfield.
- **Phases of play.** Each team is always in a phase: *in possession*,
  *out of possession*, or the *counter-press* — the two seconds after
  losing the ball, when the two nearest men hunt it together before
  the block resets into its defensive shape.
- **Pressing.** Out of possession, only the nearest man presses the
  carrier. The second nearest is the cover man: he takes the goal-side
  lane between the ball and his own goal, cutting the forward pass
  instead of chasing — nobody else leaves the shape, so there is no
  dog-piling, and a keeper holding the ball is never charged.
- **Support runs.** In possession there is always a passing option: the
  forward runs in behind the deepest defender on the diagonal, the
  defenders spread wide and deep as build-up outlets, and the pivot
  takes the triangle — level with the carrier, a touch behind him, on
  whichever side has more room.

## Controls

| Input | Action |
|---|---|
| WASD / Arrow keys | Move the controlled player |
| J | Pass to the most open teammate (target line shows the lane) |
| K | Shoot at goal |
| Space (hold & release) | Charge shot power, release to shoot |
| Shift | Sprint (drains the stamina bar under your player) |
| L | Tackle |
| Tab / Right-click | Switch controlled player |
| Left-click | Pass toward the click point (the best-placed teammate that way) |
| M | Mute |
| R / Play Again button | Restart after FULL TIME |

The controlled player is marked with a yellow ring and a cyan triangle
pointer. Player switching has a short lock with hysteresis, so control does
not flicker between nearby teammates.

## Run it locally

```
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. `serve.ts` is only a
development convenience; the game itself is the static `game/` folder and can
be served by any static file server.

Screenshot scenes used for the entry's screenshots are real frozen moments of
the game's own state, available at `http://localhost:8080/?shot=1` … `?shot=4`.

## Hand-in program

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
into `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
