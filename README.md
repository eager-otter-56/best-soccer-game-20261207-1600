[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/eager-otter-56/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/eager-otter-56/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Pocket Pitch: 3-Minute Cup

A top-down 5-a-side soccer game that runs entirely in the browser — no build
step, no network, just the static files under `game/`. One match, three
minutes, first to brag: build up through midfield, sprint until your legs go,
and put it past a keeper who actually dives.

- **Home (red) vs Away (blue)**, 1-2-1 formations: GK, DF, two MF, FW.
- A real match clock: 3:00 down to FULL TIME, with a stats screen (score,
  shots, possession) and a Play Again button when it ends.
- Passing with a visible target line and lead passes, rising shots with a
  dotted flight trail and a separating shadow, per-player stamina that fades
  your sprint and dims your shirt, tackles, keeper dives and punts, throw-ins
  and kick-offs, and a crowd that jumps when the ball crosses the line.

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
