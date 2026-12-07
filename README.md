[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/eager-otter-56/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/eager-otter-56/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Pocket Pitch: 3-Minute Cup

A top-down 5-a-side soccer game that runs entirely in the browser — no build
step, no network, just the static files under `game/`. One match, three
minutes, first to brag: build up through midfield, sprint until your legs go,
and put it past a keeper who actually dives.

- **Home (red) vs Away (blue)**, 2-1-1 formations: GK, two DF, MF, FW.
- A real match clock: 3:00 down to FULL TIME, with a stats screen (score,
  shots, possession) and a Play Again button when it ends.
- Passing with a visible target line and lead passes, rising shots with a
  dotted flight trail and a separating shadow, per-player stamina that fades
  your sprint and dims your shirt, tackles, keeper dives and punts, throw-ins
  and kick-offs, and a crowd that jumps when the ball crosses the line.

## Tactics

Both teams — the CPU side and your own off-ball teammates — play from the
same tactical system in `game/src/tactics.js`. `ai.js` only decides what
the man on the ball does (dribble, pass, shoot, tackle) and what the
keeper does; everything about where the other eight players stand and
run lives in `tactics.js`.

- **Formation & team shape.** A 2-1-1 (GK, two DF on one line, an MF
  pivot, an FW) whose anchors slide sideways with the ball as one block.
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
| Left-click | Pass toward the click point |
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
