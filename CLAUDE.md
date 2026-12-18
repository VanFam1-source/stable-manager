# Stable Manager: notes for Claude sessions

Original horse racing game for Brandon and friends: raise, train (minigames), race, breed.
Inspired by arcade stable games in spirit only. Our own name, horses, track, art and screen layout.
Do not copy any existing game's name, art, data tables or look.

## Layout
- Plain JS ES modules, no build step. three.js is vendored in `vendor/three/` and mapped with an import map.
- `js/data.js`: every tuning number. Values marked GUESS are Claude's picks awaiting Brandon's review.
- `js/track.js`, `js/race-sim.js`, `js/rng.js`, `js/horse.js`, `js/horse-code.js`: pure logic, no DOM, no three.js. Must run headless in Node.
- `js/horse.js` is the horse record (identity, lineage, look, genes, stats, skills, condition, career) and random foals; `js/horse-code.js` packs it into a shareable code. Design note: `docs/horse-code.md`. Only append to the lists in data.js that codes index into (coats, traits, races...); never reorder. Never edit an old code format; add a new version.
- `js/world.js`, `js/horses.js`, `js/textures.js`, `js/director.js`, `js/race-main.js`: rendering.
- `race/`: the TV race view. `index.html` at the root is the hub.
- Planned (not built): solo mode on the phone, TV host plus phones as jockey panels, horse codes that carry a horse between devices.

## Tests
- `node tests/horse-code-test.js [n]`: horse record and code: round trips, corrupted codes rejected, versions, foal generator.
- `node tests/race-headless.js [n]`: n races headless; checks timing, spread, win balance, track continuity.
- `node tests/look-test.js [outDir]`: headless Chromium, checks for page errors, saves a screenshot per camera shot.
- Local server: `node tools/serve.js` then open http://localhost:8123/

## Conventions
- Hosting: GitHub Pages from main, root. Every merge to main deploys.
- Small, low-stakes changes may merge to main once tests pass; tell Brandon after. Bigger or irreversible steps need his OK.
- Every commit ends with `Co-authored-by: VanFam1-source <291631381+VanFam1-source@users.noreply.github.com>` beside Claude's own attribution.
- PRs: assign VanFam1-source and request his review.
- Asset licenses go in CREDITS.md before an asset is committed.
