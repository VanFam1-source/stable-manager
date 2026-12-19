// Plays the phone solo loop in headless Chromium at phone size: open a stable, pick and name a
// foal, feed, train, race (with real whip and hold taps), talk, export and re-import the code,
// next day. Fails on any page error. Saves screenshots. Usage: node tests/solo-ui-test.js [outDir]
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.js';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const out = process.argv[2] || 'tests/out/solo';
const fs = await import('node:fs'); fs.mkdirSync(out, { recursive: true });
const server = await serve(8125);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL', m); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const click = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(120); };

await page.goto('http://localhost:8125/play/?reset&speed=12');
await shot('01-welcome');
await page.fill('#owner', 'Test Barn');
await click('#start');
await page.waitForSelector('.thumb3d', { timeout: 30000 }).catch(() => fail('3D thumbnails did not show'));
await page.waitForTimeout(600);
await shot('02-foals');
await click('.card');
await page.fill('#nm', 'Deep Dish Dreams');
await click('#main');
await shot('03-name');
await click('#ok');
await page.waitForSelector('[data-step="feed"]');
await page.waitForSelector('.stage.is3d', { timeout: 30000 }).catch(() => fail('3D paddock did not show'));
await page.waitForTimeout(1500);
await shot('04-horse');

// Feed
await click('[data-step="feed"]'); await shot('05-feed'); await click('.pick'); await page.waitForTimeout(1500); await shot('05b-fed');
// Train: play one real minigame frame for the screenshot, then score it automatically.
await click('[data-step="train"]'); await shot('06-train');
await page.evaluate(() => { window.__solo.autoScore = 0.82; });
await click('[data-t="pace"]');
await page.waitForSelector('.grade'); await page.waitForTimeout(500); await shot('07-grade');
await click('#ok'); // goes straight to the race card

// Race
const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.__solo.stable.horses[0])));
await page.waitForSelector('.race'); await shot('08-card');
await click('.race');
await page.waitForSelector('#rvWhipBtn');
await page.waitForFunction(() => window.__solo.race && window.__solo.race.state.t > 0.3, null, { timeout: 60000 }); // after the countdown
const whip = page.locator('#rvWhipBtn'), hold = page.locator('#rvHold');
for (let i = 0; i < 4; i++) { await whip.tap(); await page.waitForTimeout(150); }
await shot('09-race-early');
await hold.dispatchEvent('pointerdown'); await page.waitForTimeout(1500); await hold.dispatchEvent('pointerup');
await page.waitForTimeout(1500); await shot('10-race-mid');
const panel = await page.evaluate(() => window.__solo.race.panel(window.__solo.race.state.runners.findIndex((r) => r.rider === 'player')));
if (!(panel.whips >= 4)) fail(`whip taps did not reach the sim (${panel.whips})`);
await page.waitForSelector('#talk', { timeout: 60000 });
await shot('11-results');
await click('#talk'); await shot('12-talk');
await click('[data-o="Pat"]'); await page.waitForTimeout(1200); await shot('13-reaction');
await click('#stable'); await click('.card');
const after = await page.evaluate(() => window.__solo.stable.horses[0]);
if (after.career.starts !== before.career.starts + 1) fail('race not recorded');
if (!(after.condition.fatigue > 0)) fail('no fatigue after racing');

// Code out and back in.
await click('#code'); await shot('14-code');
const code = (await page.textContent('#codeText')).trim();
await page.evaluate(() => { const s = window.__solo.stable; s.horses = []; window.__solo.save(); });
await page.goto('http://localhost:8125/play/?speed=12');
await click('#codes');
await page.fill('#code', code.slice(0, -1) + (code.endsWith('0') ? '1' : '0'));
await click('#add');
const err = await page.textContent('#err');
if (!err.trim() || (await page.evaluate(() => window.__solo.stable.horses.length)) !== 0) fail(`a damaged code was not rejected: "${err}"`);
await page.fill('#code', code.toLowerCase());
await click('#add');
const back = await page.evaluate(() => window.__solo.stable.horses[0]);
if (!back || back.name !== 'Deep Dish Dreams' || back.career.starts !== 1) fail('code did not bring the horse back');
await click('[data-step="next"]');
await page.waitForTimeout(800);
const day = await page.evaluate(() => window.__solo.stable.day);
if (day !== 2) fail('next day did not advance');
await shot('15-stable-day2');

// One real minigame round for each drill, just to make sure each one runs without errors.
for (const id of ['gate', 'pace', 'turns', 'hill']) {
  await page.evaluate(() => { delete window.__solo.autoScore; const s = window.__solo.stable; s.today = {}; window.__solo.go.horseScreen(s.horses[0].id); });
  await click('[data-step="train"]'); await click(`[data-t="${id}"]`);
  await page.waitForTimeout(1600);
  const cv = page.locator('.mg-cv'); await cv.tap(); await page.waitForTimeout(400); await cv.tap();
  await shot(`16-mg-${id}`);
  await page.waitForSelector('.grade', { timeout: 30000 });
  await page.evaluate(() => window.__solo.go.stableScreen());
}

if (errors.length) fail('page errors:\n' + errors.join('\n'));
await browser.close(); server.close();
console.log(fails ? `${fails} FAILED` : `PASS (screenshots in ${out})`);
process.exit(fails ? 1 : 0);
