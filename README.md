# Underglow

A solo puzzle game about building a glowing cavern. It runs in a browser, offline, with nothing to install.

## Play

Open `index.html` in Chrome, Edge or Firefox. Double-clicking it is enough.

Each turn you take one of four clusters and stack its three pieces on the cavern floor. The oldest cluster you leave behind crumbles into the chasm. Build the habitats shown on the creature cards and the creatures move in. The full rules are under **How to play** in the game.

- **Planner:** point at a creature you follow to see the best place for it. Click its card to keep that on the floor while you build.
- **Embers:** you start with one and earn another for each creature card you finish. Spend one to hold every ledge for a turn, or to bring four new callers.
- **Wishes:** each deal has two extra goals worth points at the end.
- **Scenarios:** 30 deals in five chapters, each with goals of its own and often a changed rule: a turn limit, fewer ledges, falling rock, rising water, a floor that drops away, old ruins to build on. Meet every goal for the first star. Click the scenario's name during play to read its rules again.
- **Settings:** sound and music levels, animation speed, picture quality, ending turns by itself, and tips.

There are four caverns and 30 scenarios, each with three stars to earn. Your best scores and an unfinished game are kept in the browser.

| Key | Does |
| --- | --- |
| 1 to 4 | Take a cluster, or pick a piece in hand |
| Arrows, then Enter | Choose a hex and place the piece |
| Enter | End the turn |
| Z | Undo, back to the start of the turn |
| Q, E, or drag | Turn the cavern |
| H, M | Help, mute |
| Escape | Cancel |

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/style.css` | The page |
| `js/cards.js` | Creatures, habitats, points, caverns and wishes: change the balance here |
| `js/scenarios.js` | The 30 scenarios: goals, changed rules, maps and star marks |
| `js/engine.js` | The rules, with no drawing, so they can be tested alone |
| `js/art.js`, `js/draw.js` | The creature drawings and the small icons |
| `js/pieces.js` | The 3D shapes and materials, all built before play starts |
| `js/effects.js` | Sparks, rings, flashes, beams and falling rock |
| `js/backdrop.js` | The cave behind the floor |
| `js/scene.js` | How everything moves: springs, arcs, camera and input |
| `js/audio.js` | Sound and music, all synthesised |
| `js/panels.js` | Help, field guide and settings |
| `js/app.js` | Joins the rules, the scene and the page |
| `vendor/`, `fonts/` | three.js (MIT), Grenze Gotisch and Alegreya Sans (SIL OFL), with their licences |

## Tests

```
node --test tests/*.test.js          # rules, random play, and a three-star win for every scenario
node tests/bot.js 48                 # a bot plays 48 games per cavern and reports the balance
PLAYWRIGHT=/path/to/playwright-core CHROME=/path/to/chrome node tests/browser.js cradle
PLAYWRIGHT=... CHROME=... node tests/features.js tools
PLAYWRIGHT=... CHROME=... node tests/story.js pools,loose
PLAYWRIGHT=... CHROME=... node tests/edges.js all
PLAYWRIGHT=... CHROME=... node tests/monkey.js 7 1280x800 40
```

`browser.js` plays a full game on the real page with the network off, and checks every turn that the 3D scene shows exactly what the rules say. Replace `cradle` with `gallery`, `sinkhole` or `fault`, or with `live` to run on the real clock. `features.js` checks one area at a time: `tools`, `ends`, `tips`, `phone`, `plots` or `cards`. `story.js` plays scenarios from the menu to the results by following the winning lines in `tests/lines.json`. `edges.js` goes through awkward moments one by one, such as double clicks, held keys, a second finger, damaged saves and odd window shapes. `monkey.js` clicks, drags and types at random near the end of a game: give it a seed, a window size, a number of seconds and, if you like, a scenario.

To add or change a scenario, edit `js/scenarios.js`, then run `node tests/solve.js 40 a,b,c yourscenario best.json`. It shows how often a test player wins on each deal and saves the best line. Copy that line into `tests/lines.json`, and set the deal and star marks in `TUNED`.

## Origin

The name, creatures, art, caverns, cards, scoring and music were made for this project. It belongs to the same family as other games about drafting pieces and matching habitats, and uses no artwork, cards or text from any of them.
