# Race night (play together)

Two to four friends in one room. The TV (any browser on a big screen, `tv/`) hosts the race in 3D;
each phone (`play/`, button "Race night with friends") is the rider's reins. Each rider brings a
horse from their own stable; the TV only borrows it for the race and never keeps it.

## How it fits together

| Piece | File |
|---|---|
| Room rules: joining with a horse code, refusals, ready, field, results | `js/party.js` (pure, Node-tested) |
| Phones to TV over WebRTC (PeerJS broker) or BroadcastChannel for tests | `js/net.js` |
| TV page: lobby, room code, QR, race, relaying whip and hold, results | `tv/`, `js/tv-main.js` |
| The 3D race scene, now shared by the look test and the TV | `js/race-scene.js` |
| Phone screens: join, lobby, reins, result and talk | `js/solo/together.js` |
| Numbers | `PARTY` and `PARTY_RACES` in `js/data.js` |

Flow: TV opens a room with a 4-letter code and a QR to `play/?join=CODE`. A phone picks a horse
and sends its horse code. The TV checks it (reads, not retired, not too tired, not already in).
Everyone taps READY (or the TV host presses Enter) and the TV builds the field: riders in random
stalls, computer horses near the riders' average rating in the rest. The TV runs
`js/stable-race.js`; phones send `whip` and `hold`; the TV sends each phone its rider panel
(breath, whip meter, sweet spot, position, a mini map) ten times a second. When the last horse
finishes, each phone gets its result and writes it into its own horse (record, earnings,
tiredness) with the same `recordRace` as solo, then can talk to the horse and go again.

Messages (JSON): phone to TV `hello {pid, owner, code}`, `ready {on}`, `whip`, `hold {on}`,
`leave`, `ping`. TV to phone `joined`, `refused {error}`, `lobby`, `wait`, `start {stall, race,
countdown}`, `go`, `panel`, `whipped {eff}`, `result`, `pong`.

## The arcade original and ours

| The original | Ours | Built? |
|---|---|---|
| Several players at one cabinet, one big screen, each at their own seat with buttons | One TV, up to four phones as the reins | Yes |
| Insert your card to bring your horse | Phone sends the horse's code; the TV checks it | Yes |
| Empty gates filled by computer horses | Computer horses near the riders' level | Yes |
| Group race results go on each card | Result goes back to each phone and into the horse's record | Yes |
| Whip and hold buttons during the race | WHIP and HOLD on the phone, same rules as solo | Yes |
| Betting on other players' horses | Not built | Later, if wanted |

## Tests

- `node tests/party-test.js [races]`: room rules and many scripted races, headless.
- `node tests/night-ui-test.js [outDir]`: TV plus two phones in headless Chromium over
  BroadcastChannel: join, refuse a duplicate horse, ready, ride, results into the horses, talk,
  lobby again, a phone walking off mid-race.
- `node tests/night-ui-test.js [outDir] --peer`: the same over real WebRTC through a PeerJS
  server on localhost (needs `npm i peer` in `/tmp/deps`). Not part of `npm test`.

Try it on one computer: open `tv/?net=local` in one tab and the QR link in other tabs of the same
browser.

## Guesses to review (answer "default" to keep any)

1. Connection: WebRTC through PeerJS's free public broker (0.peerjs.com), as in Chi Brawlers'
   couch mode. No server of ours. If the broker is down, race night can't start; if a network
   blocks WebRTC (some guest or school Wi-Fi) a phone can't join. Fallback later: our own tiny
   broker, or Firebase.
2. Up to 4 riders per race; the other stalls are computer horses.
3. Computer horses sit 2 points under the riders' average rating, jockeys 0.5 to 0.85.
4. Race night races count on the horse's record, earnings and tiredness, but don't use up the
   day's solo race. No prize foods from race night.
5. Purse $40,000 per race, split like any race (55/20/12/8/5%).
6. Distance and surface are random each race; the TV can reroll with N (or by clicking the race box).
7. The race starts when every connected rider is ready, 1.5 s after the last tap; the TV can start
   early with Enter. 4 s in the gate before the off.
8. A phone that goes quiet for 7 s is dropped; its horse finishes the race with a computer jockey
   and that rider still gets the result if they come back before it ends (otherwise none is saved).
9. The phone shows a mini map and the panel, not the 3D race; eyes are meant to be on the TV.
10. Race names are ours (Porch Light Cup, Back Forty Derby...).
