# Senja Cup ⚽

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/feriyansyahlubis/soccer-game-20261207/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/feriyansyahlubis/soccer-game-20261207/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

**Senja Cup** is a complete 5-a-side arcade soccer game, built for the
[make.fun "Make the best soccer game" bounty](https://make.fun/c/best-soccer-game-20261207-1600).
SENJA FC (sunset orange) takes on BIRU LAUT (sea blue) in a two-minute
dusk derby under the floodlights — build the move, pick your moment, beat
the keeper.

![Senja Cup cover](screenshots/1-cover.jpg)

## Play it

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). No build step, no network requests, no accounts —
plain static files, vanilla JavaScript on a 2D canvas.

## How to play

| Input | Action |
|---|---|
| WASD / arrow keys | Move (you control the orange outfielder nearest the ball) |
| SHIFT | Sprint — drains stamina, shown as a ring under your player |
| Z or C | Pass to the most open teammate |
| SPACE or X | Shoot — hold to charge the shot, release to strike |
| Mouse click | Shoot toward the pointer (hold SPACE first to charge it) |
| Mouse right-click | Pass toward the pointer |
| P | Pause |
| M | Mute |
| ENTER / R | Kick off, play again after full time |

## What's in the game

- **A full match**: kick-off, two-minute clock, goals, celebrations, full
  time with scorers and match stats, restart.
- **Real soccer**: passing lanes, pressing defenders, tackles, shots that
  rise off the boot, goalkeepers who track the ball and dive at hard shots,
  and blocks when a defender throws a body at a shot.
- **Stamina**: sprinting drains it; a tired player runs slower, so sprint
  with intent.
- **Feel**: a crowd that bounces in the stands and erupts on a goal,
  confetti, screen shake, a "GOAL!" banner, and synthesised WebAudio sound
  (whistle, kick thump, crowd roar, horn) — no audio files.
- **Original everything**: our own teams, kits, names and dusk setting.
  Nothing is copied from a commercial game.

## Structure

```
main.ts            hands the entry in: copies game/ + screenshots/ to
                   /output and writes /output/dossier.json
serve.ts           tiny static server for local play (node serve.ts)
game/
  index.html       the page: canvas + module entry
  src/
    config.js      every tunable number (pitch, teams, tuning, RNG)
    input.js       keyboard + mouse state
    physics.js     ball + player movement, tackles, deflections
    ai.js          teammates, pressing, goalkeepers, passing choices
    match.js       state machine: kick-off, play, goal, full time
    render.js      everything drawn: pitch, crowd, players, HUD
    shots.js       deterministic staged scenes for the screenshots
    audio.js       synthesised WebAudio sound effects
    main.js        boot, game loop, screenshot scenes
screenshots/      1-cover, 2-action, 3-goal, 4-fulltime (real renders)
vendor/
  makefun-game.ts  the kit's dossier library, unchanged
```

## Hand-in check

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Two runs write byte-identical output (verified).

## License

MIT — see [LICENSE](LICENSE).
