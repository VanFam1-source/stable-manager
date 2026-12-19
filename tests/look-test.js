// Opens the race in headless Chromium, checks for errors, and saves screenshots
// of each camera shot at key moments. Usage: node tests/look-test.js [outDir]
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = process.argv[2] || 'tests/out';
const fs = await import('node:fs'); fs.mkdirSync(out, { recursive: true });
const server = await serve(8124);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:8124/race/?seed=42&dpr=1');
await page.waitForFunction(() => window.__race && window.__race.ready, null, { timeout: 60000 });

const shots = [
  ['gate', 0.5], ['gate', 3], ['chase', 12], ['side', 20], ['head', 28], ['blimp', 40], ['rail', 50], ['chase', 62], ['side', 74], ['finish', 82], ['winner', 92],
];
let t = 0; let fails = 0;
for (const [cam, at] of shots) {
  await page.evaluate(([dt]) => window.__race.advance(dt), [at - t]); t = at;
  await page.evaluate((c) => window.__race.shot(c), cam);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${String(at).padStart(3, '0')}-${cam}.png` });
}
// Broadcast segments after the finish: slow-motion replay, then the photo-finish still.
for (const want of ['replay', 'photo', 'results']) {
  for (let i = 0; i < 80; i++) {
    if ((await page.evaluate(() => window.__race.phase)) === want) break;
    await page.evaluate(() => window.__race.advance(0.5));
  }
  const ph = await page.evaluate(() => window.__race.phase);
  if (ph !== want) { console.log(`FAIL never reached ${want} (at ${ph})`); fails++; continue; }
  if (want === 'replay') await page.evaluate(() => window.__race.advance(6));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/zz-${want}.png` });
}
const st = await page.evaluate(() => ({ done: window.__race.state.done, t: window.__race.state.t, order: window.__race.state.order.map((r) => r.name) }));
console.log('race done', st.done, 't', st.t.toFixed(1), 'winner', st.order[0]);
if (!st.done) { console.log('FAIL race did not finish in time'); fails++; }
if (errors.length) { console.log('FAIL page errors:\n' + errors.join('\n')); fails++; }
await browser.close(); server.close();
console.log(fails ? 'FAILED' : `PASS (screenshots in ${out})`);
process.exit(fails ? 1 : 0);
