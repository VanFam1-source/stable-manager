# Stable Manager: notes for Claude sessions

Original horse racing game for Brandon and friends: raise, train (minigames), race, breed.
Inspired by arcade stable games in spirit only. Our own name, horses, track, art and screen layout.
Do not copy any existing game's name, art, data tables or look.

## Layout
- Plain JS ES modules, no build step. three.js is vendored in `vendor/three/` and mapped with an import map.
- `js/data.js`: every tuning number. Values marked GUESS are Claude's picks awaiting Brandon's review.
- `js/track.js`, `js/race-sim.js`, `js/rng.js`, `js/horse.js`, `js/horse-code.js`, `js/stable-race.js`, `js/care.js`, `js/races.js`, `js/stable.js`: pure logic, no DOM, no three.js. Must run headless in Node.
- Solo loop (phone): `play/` page, `js/solo/` screens, minigames and 2D race view. `js/stable-race.js` is the real stats-driven race with whip and hold; `js/race-sim.js` is only the look test's. Design note and feature checklist: `docs/solo-loop.md`.
- `js/horse.js` is the horse record (identity, lineage, look, genes, stats, skills, condition, career) and random foals; `js/horse-code.js` packs it into a shareable code. Design note: `docs/horse-code.md`. Only append to the lists in data.js that codes index into (coats, traits, races...); never reorder. Never edit an old code format; add a new version.
- `js/world.js`, `js/horses.js`, `js/textures.js`, `js/director.js`, `js/race-scene.js`: rendering. `js/race-scene.js` is the TV race scene shared by `js/race-main.js` (look test) and `js/tv-main.js` (race night).
- Race night (play together): `tv/` page, `js/tv-main.js`, room rules `js/party.js` (pure), transport `js/net.js` (PeerJS WebRTC, or `?net=local` BroadcastChannel), phone side `js/solo/together.js`. Design note and guesses: `docs/play-together.md`.
- `css/theme.css`: shared look ("night meet" arcade cabinet: navy chrome panels, gold slanted type, Russo One + Barlow Condensed). Use its sm- classes and --sm- variables for any new screen or TV overlay.
- `race/`: the TV race look test. `tv/`: race night host. `play/`: solo mode and race night reins on the phone. `index.html` at the root is the hub.
- Planned (not built): breeding, QR codes for horse codes.

## Tests
- `node tests/horse-code-test.js [n]`: horse record and code: round trips, corrupted codes rejected, versions, foal generator.
- `node tests/race-headless.js [n]`: n races headless; checks timing, spread, win balance, track continuity.
- `node tests/solo-test.js [n]`: solo rules headless: race balance, riding, training caps, a full career, save and import.
- `node tests/solo-ui-test.js [outDir]`: plays the phone screens at iPhone size in headless Chromium.
- `node tests/look-test.js [outDir]`: headless Chromium, checks for page errors, saves a screenshot per camera shot.
- `node tests/party-test.js [n]`: race night room rules headless.
- `node tests/night-ui-test.js [outDir] [--peer]`: TV plus two phones in headless Chromium; `--peer` uses real WebRTC via a local PeerJS server.
- Local server: `node tools/serve.js` then open http://localhost:8123/

## Conventions
- Hosting: GitHub Pages from main, root. Every merge to main deploys.
- Small, low-stakes changes may merge to main once tests pass; tell Brandon after. Bigger or irreversible steps need his OK.
- Every commit ends with `Co-authored-by: VanFam1-source <291631381+VanFam1-source@users.noreply.github.com>` beside Claude's own attribution.
- PRs: assign VanFam1-source and request his review.
- Asset licenses go in CREDITS.md before an asset is committed.
