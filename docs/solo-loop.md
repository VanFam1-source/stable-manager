# Solo stable loop

The phone game: raise a foal, feed it, train it through minigames, ride it in races, talk to it
after, retire it at the end of its career, and keep its code. Play at `play/` (hub button
"PLAY SOLO").

Code: `js/stable-race.js` (the race), `js/care.js` (feeding, training, talking, fatigue, ageing,
retirement), `js/races.js` (race card, classes, computer fields, prizes), `js/stable.js` (the
saved stable, codes in and out), `js/solo/` (phone screens, minigames, 2D race view).
Numbers: the "Solo stable loop" section of `js/data.js`, all GUESS.
Tests: `node tests/solo-test.js` (rules, headless), `node tests/solo-ui-test.js` (plays the
phone screens in headless Chromium at iPhone size).

## Feature by feature: the arcade original and ours

Sources: the fan preservation handbooks at doc.johnreevesiii.com (Beginner's Handbook, Stable
Management manual) and the card-track spreadsheet Brandon shared. We match the loop and the
mechanics; names, numbers, art, text and layout are ours.

| The original | Ours | Built? |
|---|---|---|
| Breed your first horse from two computer horses, then name it and pick silks | Pick one of three foals born at the farm (each shows sire, dam, temperament, surface and distance leanings, and 1-3 stars of promise), name it, pick silk pattern and two colours | Yes. Real breeding is next |
| Card holds the horse; card is your save | Stable saved on the phone; the horse code is the export and the backup; paste a code to bring a horse in | Yes. QR comes later |
| Three hidden internals (stamina, speed, sharpness) | Four hidden core stats (speed, stamina, grit, agility), shown only as a trainer's read: raw, fair, good, strong, elite | Yes |
| Six visible race stats (start, corner, out of the box, competing, tenacious, spurt) | Five race skills: break, rating, cornering, fight, kick | Yes |
| Leg type set by where Start ranks | Running style set by where break ranks among the pace skills: front runner, stalker, closer, all-rounder. Changes as you train | Yes |
| Feeding: foods that add race stats; special foods won from training and big races | Four basic feeds always in the bin; four prize foods won from S/A training grades, wins and big races. Each horse has a secret favourite food | Yes |
| Training minigames, each raising a pair of stats, graded | Four drills, each works two skills and one core stat, graded S to D: Gate Drill (tap on the open), Pace Work (hold to keep in the band), Turn School (drag along the rail), Hill Sprints (tap on the beat) | Yes |
| Rest | Rest day: big fatigue drop, a little bond | Yes |
| Tiredness | Fatigue 0-100: training and racing add it, whips add more, a day takes 25 off. Tired horses run slower and learn less; at 85 the vet says no racing | Yes |
| Hearts (bond); talk to the horse after the race; personality decides what it likes | Bond 0-100 shown as five hearts; after each race pick Praise, Pat, Push or Leave; each of six temperaments reacts differently, and differently after a good or bad run. Bond makes the whip work better | Yes |
| In-race whip button, hold button; whip effect meter that drops when overused; best whip points depend on leg type | WHIP (tap) and HOLD (press). Breath bar and whip meter on screen; whips cost breath and wear the meter; holding saves breath and refills the meter; a "sweet spot" light shows when your style's whips land full strength. Mashing the whip empties the horse | Yes |
| Race classes from handicap up to G1, G1 needs big earnings; mixed distances, dirt and turf | Maiden, Novice, Handicap (weights by earnings), Allowance, Stakes (100k earned), Feature races (300k earned, eight named races, each a title). Card of three races a day, 1200-2400 m, turf or dirt, with hints (good trip, suits dirt, tough field) | Yes |
| Win/place/show record, earnings, G1 titles | Same kinds of record, last five finishes, titles from feature races | Yes |
| Horse slows after about 30 races, auto-retires later | Loses a step now and then after 30 starts; must retire at 40; may retire any time after 8 | Yes |
| Retired horses become sires and dams | Retired horses go to the paddock with their codes kept | Paddock yes, breeding next |
| Several players in one race at the cabinet | TV hosts the race, phones are the jockey panels (`docs/play-together.md`) | Yes |
| Growth type | Early, steady or late developer: early horses learn faster in the first half of the career, late ones in the second | Yes (ours) |

## How a race works

Every horse cruises at a pace set by speed, with a tank of breath set by stamina and the
distance. Running faster burns breath faster. A whip gives a short push, costs breath, and
wears down the whip meter; outside your style's sweet spots it lands at under half strength.
Holding gives up about 3% pace but burns breath at less than half the rate and refills the
meter twice as fast. In the last 400 m the kick skill adds a burst if breath is left; fight adds
a push when another horse is alongside; out of breath, a horse slows hard, less so with grit.
Cornering (with agility) cuts what's lost on the turns. Fatigue slows, bond strengthens whips,
surface and distance leanings add or take a little.

Balance check from `tests/solo-test.js` (1600 m, eight runners, fair computer jockey on our
horse): even horse wins about 21%, 8 points better about 69%, 8 points worse about 1%. Riding
well beats not riding at all; mashing the whip finishes last every time.

## Guesses to review (answer "default" to keep any)

1. One "day" = each horse may eat once, train once and race once; you press Next Day.
2. Career: 40 races then retirement (the code allows up to 63), retire by choice after 8.
3. Race lengths 1200-2400 m; a 1600 m race takes about 100 s on the phone.
4. Classes and entry rules: Maiden (no wins), Novice (2 wins or fewer), Handicap, Allowance (1 win), Stakes ($100k earned), Feature ($300k). Purses $8k up to $250k, split 55/20/12/8/5%.
5. Drill gains: grade A adds about 6 and 3 points to the two skills and 4 to the core stat; S adds 40% more; D takes a core point away.
6. Skill ceiling: 40 plus 8 per point of talent (so 48-96).
7. Fatigue: drills 9-14, races 16-30 plus a little per whip, Next Day takes 25 off, rest day 40, no racing at 85.
8. Talk options Praise, Pat, Push, Leave and how each temperament takes them.
9. Running style rule (break's rank among break, rating, fight, kick) and each style's sweet spots.
10. Whip and hold feel: push size, breath cost, meter drain (about 6 quick whips empties it), hold slows 3%.
11. The trainer's read words for hidden stats (raw under 25, fair, good, strong, elite at 70+).
12. Four basic feeds and four prize foods, and the secret favourite food.
13. Race view on the phone is 2D trackside with a mini map; the 3D view stays on the TV.
14. Computer horses are random each race, built around the class level.

## Next steps (seams left)

- Play together: the TV runs the 3D race from `createStableRace` (same runner fields as the look
  test), phones send whip and hold for their own runner. `race.whip(id)` and `race.hold(id, on)`
  are the whole control surface.
- Breeding: retired horses in the paddock, `makeFoal(rng, {sire, dam})` already records parents;
  mixing genes is the missing piece.
- Friends' horses as rivals in solo: `makeField(player, race, rng, guests)` already takes guest
  records ridden by the computer.
- QR show and scan for codes.
