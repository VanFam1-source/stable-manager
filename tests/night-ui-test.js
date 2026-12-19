// Race night end to end in headless Chromium: the TV page and two phones. The phones join the TV's
// room, ready up, ride (whip and hold taps), get results written into their horses, talk, and go
// back to the lobby. Fails on any page error. Saves screenshots.
// Usage: node tests/night-ui-test.js [outDir] [--peer]
//   default: phones and TV talk over BroadcastChannel (?net=local), all in one browser.
//   --peer:  real WebRTC through a PeerJS server started here on localhost (needs `npm i peer` in
//            /tmp/deps or NODE_PATH); the same transport the live site uses, minus the public broker.
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.js';
import { newStable, addHorse, toJSON } from '../js/stable.js';
import { makeFoal } from '../js/horse.js';
import { makeRng } from '../js/rng.js';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const args = process.argv.slice(2);
const usePeer = args.includes('--peer');
const out = args.find((a) => !a.startsWith('--')) || 'tests/out/night';
const fs = await import('node:fs'); fs.mkdirSync(out, { recursive: true });
const server = await serve(8126);
let netQ = 'net=local', peerServer = null;
if (usePeer) {
  const req2 = createRequire('/tmp/deps/package.json');
  const { PeerServer } = req2('peer');
  peerServer = PeerServer({ port: 9010, path: '/', host: '127.0.0.1' });
  await new Promise((r) => setTimeout(r, 500));
  netQ = 'peer=localhost:9010';
}

// A stable with two fresh horses; both phones share this browser's storage, so each takes one.
const rng = makeRng(3);
const st = newStable('Test Barn');
for (const name of ['Porch Light', 'Late Show']) { const h = makeFoal(rng); addHorse(st, h, name); }
const save = toJSON(st);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext();
await ctx.addInitScript((s) => { if (!localStorage.getItem('stable-manager.solo')) localStorage.setItem('stable-manager.solo', s); }, save);
const errors = [];
const watch = (page, who) => {
  page.on('pageerror', (e) => errors.push(`${who}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(`${who}: ${m.text()}`); });
};
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL', m); };

const tv = await ctx.newPage(); await tv.setViewportSize({ width: 1280, height: 720 }); watch(tv, 'tv');
await tv.goto(`http://localhost:8126/tv/?${netQ}&room=TEST&seed=5&dpr=1&quality=low`);
await tv.waitForFunction(() => window.__tv && window.__tv.ready, null, { timeout: 90000 });
if ((await tv.evaluate(() => window.__tv.code)) !== 'TEST') fail('room code not TEST');
await tv.waitForTimeout(300);
await tv.screenshot({ path: `${out}/01-tv-lobby-empty.png` });

const phone = async (n) => {
  const p = await ctx.newPage(); await p.setViewportSize(devices['iPhone 13'].viewport); watch(p, `phone${n}`);
  await p.goto(`http://localhost:8126/play/?join=TEST&${netQ}&no3d`);
  await p.waitForSelector('.rn-horse');
  return p;
};
const p1 = await phone(1);
await p1.screenshot({ path: `${out}/02-phone-join.png` });
await p1.locator('.rn-horse').nth(0).click();
await p1.waitForSelector('#ready', { timeout: 20000 }).catch(() => fail('phone 1 never reached the lobby'));
const p2 = await phone(2);
await p2.locator('.rn-horse').nth(1).click();
await p2.waitForSelector('#ready', { timeout: 20000 }).catch(() => fail('phone 2 never reached the lobby'));
await p1.waitForTimeout(400);
const players = await tv.evaluate(() => window.__tv.party.players.map((p) => p.horse.name));
if (players.length !== 2) fail(`TV has ${players.length} riders`);
await tv.screenshot({ path: `${out}/03-tv-lobby-two.png` });
await p1.screenshot({ path: `${out}/04-phone-lobby.png` });

// Same horse twice is refused.
const p3 = await phone(3);
await p3.locator('.rn-horse').nth(0).click();
await p3.waitForSelector('.err:not(:empty)', { timeout: 10000 }).then(async () => {
  const t = await p3.textContent('.err'); if (!/already in the race/.test(t)) fail(`wrong refusal: ${t}`);
}).catch(() => fail('duplicate horse not refused'));
await p3.close();

// Ready up: the TV starts by itself.
await p1.click('#ready'); await p2.click('#ready');
await tv.waitForFunction(() => window.__tv.mode === 'gate', null, { timeout: 10000 }).catch(() => fail('race did not start when all were ready'));
await p1.waitForSelector('#rvWhipBtn', { timeout: 10000 }).catch(() => fail('phone 1 has no reins'));
await tv.waitForTimeout(600);
await tv.screenshot({ path: `${out}/05-tv-gate.png` });
await tv.waitForFunction(() => window.__tv.mode === 'race', null, { timeout: 15000 }).catch(() => fail('countdown never ended'));

// Ride: phone 1 holds then whips late; phone 2 whips a few times.
const stalls = await tv.evaluate(() => window.__tv.field.seats);
const s1 = Object.values(stalls)[0];
await p1.dispatchEvent('#rvHold', 'pointerdown');
for (let i = 0; i < 4; i++) { await tv.evaluate(() => window.__tv.advance(6)); await tv.waitForTimeout(120); }
const held = await tv.evaluate(() => window.__tv.race.state.runners.filter((r) => r.held && r.rider === 'player').length);
if (held < 1) fail('hold from the phone did not reach the race');
await p1.dispatchEvent('#rvHold', 'pointerup');
await p1.waitForTimeout(300);
await p1.screenshot({ path: `${out}/06-phone-reins.png` });
await tv.screenshot({ path: `${out}/07-tv-race.png` });
let whips = 0;
for (let i = 0; i < 40; i++) {
  if (await tv.evaluate(() => window.__tv.race.state.done)) break;
  if (i % 3 === 0) { await p1.dispatchEvent('#rvWhipBtn', 'pointerdown'); await p2.dispatchEvent('#rvWhipBtn', 'pointerdown'); whips++; }
  await tv.waitForTimeout(80);
  await tv.evaluate(() => window.__tv.advance(3));
}
const w1 = await tv.evaluate((s) => window.__tv.race.state.runners[s].whips, s1);
if (w1 < 1) fail('whips from the phone did not reach the race');
await tv.waitForFunction(() => window.__tv.mode === 'results', null, { timeout: 20000 }).catch(() => fail('race did not reach results'));
await p1.waitForSelector('.big-result', { timeout: 10000 }).catch(() => fail('phone 1 got no result'));
await p2.waitForSelector('.big-result', { timeout: 10000 }).catch(() => fail('phone 2 got no result'));
await p1.screenshot({ path: `${out}/08-phone-result.png` });
// Each phone keeps its own stable in memory (here they share storage, so read memory, not the save).
const after = [await p1.evaluate(() => window.__solo.stable.horses[0].career.starts), await p2.evaluate(() => window.__solo.stable.horses[1].career.starts)];
if (after.join() !== '1,1') fail(`results not written into the horses (starts ${after})`);
// TV broadcast segments, then results.
for (let i = 0; i < 40 && (await tv.evaluate(() => window.__tv.scene.phase)) !== 'results'; i++) await tv.evaluate(() => window.__tv.advance(1));
await tv.waitForTimeout(300);
await tv.screenshot({ path: `${out}/09-tv-results.png` });

// Talk and back to the lobby with the updated horse.
await p1.locator('[data-o]').first().click();
await p1.click('#again');
await p1.waitForSelector('#ready', { timeout: 10000 }).catch(() => fail('phone 1 not back in the lobby'));
await p2.click('#again');
await tv.keyboard.press('Enter');
await tv.waitForFunction(() => window.__tv.mode === 'lobby', null, { timeout: 5000 }).catch(() => fail('TV not back to the lobby'));
const starts = await tv.evaluate(() => window.__tv.party.players.map((p) => p.horse.career.starts));
if (!starts.includes(1)) fail(`TV did not get the updated horse (starts ${starts})`);
await p1.waitForTimeout(300);
await tv.screenshot({ path: `${out}/10-tv-lobby-again.png` });

// A phone that drops out mid-race gets a computer jockey.
await p1.click('#ready'); await p2.click('#ready');
await tv.waitForFunction(() => window.__tv.mode === 'gate', null, { timeout: 10000 }).catch(() => fail('second race did not start'));
await tv.evaluate(() => window.__tv.advance(6));
await p2.close();
const s2 = Object.values(await tv.evaluate(() => window.__tv.field.seats))[1];
await tv.waitForFunction((s) => window.__tv.race.state.runners[s].rider === 'cpu', s2, { timeout: 15000 }).catch(() => fail('dropped rider did not get a computer jockey'));
for (let i = 0; i < 60 && (await tv.evaluate(() => window.__tv.mode)) !== 'results'; i++) await tv.evaluate(() => window.__tv.advance(4));
if ((await tv.evaluate(() => window.__tv.mode)) !== 'results') fail('second race did not finish');

console.log(`riders ${players.join(', ')}; whip taps ${whips}`);
if (errors.length) { fails += errors.length; console.log(errors.join('\n')); }
await browser.close(); server.close();
console.log(fails ? `${fails} FAILED` : `PASS (screenshots in ${out})`);
process.exit(fails ? 1 : 0);
