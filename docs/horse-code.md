# The horse record and horse code

Every horse is one record. The phone keeps it; the horse code carries it. A code is about 140
letters and digits (165 with the dashes), for example:

`PW0HA-H1Z30-1227D-CNHTN-RD8JC-MJW4C-80D5D-...`

You can text it, paste it, or show it as a QR code. Reading is forgiving: lower case, spaces,
missing dashes, O for zero and I or L for one all work. Any real typo is caught.

Code: `js/horse.js` (record, random foal, helpers), `js/horse-code.js` (encode and decode),
lists and ranges in `js/data.js`. Tests: `node tests/horse-code-test.js`.

## What a horse remembers

| Part | Fields | Who sees it |
|---|---|---|
| Identity | id, name (18), stable name (12), sex (colt, filly, gelding), birthday, generation, save counter | everyone |
| Lineage | sire and dam: id and name | everyone |
| Look | coat (13 so far), face mark, white legs (any of four), mane tone, gear (blinkers, hood...), silks pattern and two colours | everyone |
| Genes | ceiling for each core stat, talent (0-7) for each skill, surface lean (turf -3 to dirt +3), best distance (5-12 furlongs), running style, temperament, growth curve (early, steady, late) | hidden, hinted at |
| Core stats | speed, stamina, grit, agility, 0-100 now, can't pass the ceiling through training | hidden |
| Race skills | break, rating (settling), cornering, fight, kick, 0-100 | shown as bars |
| Condition | fatigue 0-100, bond 0-100 (shown as 0-5 horseshoes) | shown |
| Career | starts, wins, seconds, thirds, earnings, feature-race titles, last 5 finishes, retired, foals | shown |
| Traits | up to 16 learned specials (Rail Hugger, Mudlark...) | shown once earned |

The big idea: **genes are kept apart from training.** What a horse was born with (ceilings,
talents, leanings) is what breeding will pass on. What it learned (current stats and skills)
belongs to that horse's career. That split is the seam for breeding later.

The save counter goes up each time the game saves. If you have two codes for the same horse,
the game can tell which is newer, and an old code can't quietly replace a newer one.

## How the code works

1. The record is packed into bits, field by field, at a fixed size for each field.
2. A two-byte header says "this is a horse code" and which format version it is.
3. A 32-bit check is worked out from everything, then the body is scrambled with that check.
   So changing one letter garbles the whole horse and the check fails. In the tests, 16,479
   damaged codes (every one-letter change, swapped neighbours, cut-off and padded codes) were
   all rejected.
4. The bytes are written in a 32-character alphabet that has no I, L, O or U, in groups of five.

**Honest limit:** this stops typos and casual editing. It is not real security. The recipe is in
the public repo, so a determined friend could write a script to forge a horse. Without a server
nothing can stop that, and for a private group that's fine.

**Versions:** each format version has a fixed field list. A newer game reads every older code and
fills in new fields with defaults. An older game shown a newer code says "made by a newer version
of the game, refresh the page" instead of misreading it. Rule for later work: never reorder or
remove an entry in a list in data.js (coats, traits...), only add to the end; bump the format
version when a list outgrows its room.

## What we took from the arcade card map, and what is ours

From the spreadsheet we learned the *kinds* of things a horse needs: name and parents, coat and
markings, silks, hidden core stats, race skills, a split between what a horse has now and what it
passes on, fatigue, bond, a win/place/show record, earnings, big-race titles, temperament, a career
limit, a foal limit, a surface ability, and special abilities.

Ours, not copied: the stat names and how many, every range, the gene/talent design (the card keeps
separate "retirement" numbers; we keep inborn ceilings and talents instead), surface and distance
leanings, growth curve, running style, last-5 form, save counter, the coat, silk, gear, temperament,
trait and race lists, the bit layout, the check and scramble, and the text alphabet. Our codes have
nothing in common with real cards and neither can read the other.

Where we land close because it is the obvious design: name length (18, same as the card), three
sexes, a win/place/show record, white legs and face marks, standard real-world silk patterns (hoops,
sash, diamonds, stars, halves, quarters are what real racing uses), and real coat colour names.

## Guesses to review (answer "default" to keep any of them)

1. Name up to 18 characters; stable name up to 12. Letters, digits, space and apostrophe only.
2. Core stats: speed, stamina, grit, agility, each 0-100.
3. Race skills: break, rating, cornering, fight, kick, each 0-100.
4. Talent per skill 0-7 (will set how fast training raises it).
5. Career limit: 40 races, then retirement.
6. Foal limit: 10 per retired horse (the code has room for 15).
7. Bond shown as 0-5 horseshoes (every 20 points).
8. Earnings saved to the nearest 100 coins, up to about 104 million.
9. Foal genes: ceilings average 62 (most land 50-74), a foal starts at 30-45% of its ceiling, skills start at 5-22.
10. Thirteen coats, six face marks, five gear options, eight silk patterns, sixteen silk colours.
11. Six temperaments: calm, keen, lazy, bold, nervous, showoff.
12. Ten placeholder traits and eight placeholder feature races (Lantern Cup, Lakefront Mile, Iron Oaks, Harvest Stakes, Prairie Derby, Night Train Sprint, Skyline Classic, Founders Gold).
13. Foal names from two word lists ("Copper Signal", "Neon Ballad"); about 780 combinations.
14. Code length: about 140 characters. Fine to text and for a QR; too long to read out loud. If that matters, a short "race-day pass" that leaves out lineage and history is an option later.

## Not built yet (seams left)

- Training minigames: change stats, skills, fatigue and bond, then save.
- Breeding rules: mix the parents' genes. `makeFoal(rng, {sire, dam})` already records parents and generation.
- Race sim using stats: the sim still runs the look-test horses. `toRunner(horse)` already turns a record into the race view's look.
- QR display and scanning on the phone.
