# Underglow

A solo puzzle game about building a glowing cavern. It runs in a browser, offline, with nothing to install.

## Play

Open `index.html` in Chrome, Edge or Firefox. Double-clicking it is enough.

Each turn you take one of four clusters and stack its three pieces on the cavern floor. The oldest cluster you leave behind crumbles into the chasm. Build the habitats shown on the creature cards and the creatures move in. The full rules are under **How to play** in the game.

There are four caverns, each with three stars to earn. Your best scores and an unfinished game are kept in the browser.

| Key | Does |
| --- | --- |
| 1 to 4 | Take a cluster, or pick a piece in hand |
| Arrows, then Enter | Choose a hex and place the piece |
| Enter | End the turn |
| Z | Undo, back to the start of the turn |
| Q, E, or drag | Turn the cavern |
| Escape | Cancel |

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/style.css` | The page |
| `js/cards.js` | Creatures, habitats, points and caverns: change the balance here |
| `js/engine.js` | The rules, with no drawing, so they can be tested alone |
| `js/art.js` | The creature drawings |
| `js/scene.js` | The 3D cavern and its animation |
| `js/audio.js` | Sound and music, all synthesised |
| `js/app.js` | Joins the rules, the scene and the page |
| `vendor/`, `fonts/` | three.js (MIT), Grenze Gotisch and Alegreya Sans (SIL OFL), with their licences |

## Tests

```
node --test tests/engine.test.js     # rules
node tests/bot.js 48                 # a bot plays 48 games per cavern and reports the balance
PLAYWRIGHT=/path/to/playwright-core CHROME=/path/to/chrome node tests/browser.js cradle
```

The last one plays a full game on the real page with the network off. Replace `cradle` with `gallery`, `sinkhole` or `fault`, or with `live` to run on the real clock.

## Origin

The name, creatures, art, caverns, cards, scoring and music were made for this project. It belongs to the same family as other games about drafting pieces and matching habitats, and uses no artwork, cards or text from any of them.
