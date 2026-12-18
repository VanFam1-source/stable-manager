# stable-manager
Raise, train, race and breed horses with friends. Phones as controllers, TV shows the race.

**Play:** https://vanfam1-source.github.io/stable-manager/ (once GitHub Pages is on)

Current build: the race look test at `/race/`. One dirt oval, eight horses, broadcast camera cuts,
live running order, results board. Keys: C next camera, A auto camera, R new race, Space pause,
H hide overlay. Click or tap also cuts camera. Add `?seed=123` to replay a race.

Run locally: `node tools/serve.js` and open http://localhost:8123/. Tests: `npm test`.
See CLAUDE.md for the code layout and CREDITS.md for licenses.
