// Opens the horse viewer headless, checks the model loads with every clip, and saves screenshots.
// Usage: node tests/viewer-test.js [outDir]
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = process.argv[2] || 'tests/out';
const fs = await import('node:fs'); fs.mkdirSync(out, { recursive: true });
const server = await serve(8125);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:8125/viewer/');
await page.waitForFunction(() => window.__viewer && window.__viewer.ready, null, { timeout: 60000 });
const clips = await page.evaluate(() => window.__viewer.clips);
const want = ['idle', 'walk', 'trot', 'canter', 'gallop'];
let fails = 0;
for (const c of want) if (!clips.includes(c)) { console.log('FAIL missing clip', c); fails++; }
for (const [clip, coat] of [['gallop', 'bay'], ['trot', 'grey'], ['idle', 'chestnut']]) {
  await page.evaluate(([c, t]) => { window.__viewer.play(c); window.__viewer.tint(t); }, [clip, coat]);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/viewer-${clip}-${coat}.png` });
}
if (errors.length) { console.log('FAIL page errors:\n' + errors.join('\n')); fails++; }
await browser.close(); server.close();
console.log(fails ? 'FAILED' : `PASS clips: ${clips.join(', ')} (screenshots in ${out})`);
process.exit(fails ? 1 : 0);
