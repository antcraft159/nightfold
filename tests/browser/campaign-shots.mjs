// 2단계 화면을 눈으로 확인한다: node tests/browser/campaign-shots.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const out = new URL('./output/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5197, strictPort: true }, logLevel: 'error' });
await server.listen();
const { HEROES } = await server.ssrLoadModule('/src/data/heroes.ts');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[콘솔]', m.text()));
page.on('pageerror', (e) => console.log('[오류]', e.message));
await page.goto('http://localhost:5197/');
await page.waitForSelector('#start');
await page.screenshot({ path: `${out}home-new.png`, fullPage: true });
// 화면 확인용으로만 모든 골목과 대원을 연다.
await page.evaluate((ids) => {
  const k = window.__nightfold.keeper;
  k.progress = { ...k.progress, unlocked: ids, cleared: ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3'], points: 12 };
  k.onChange();
}, HEROES.map((h) => h.def.id));
await page.screenshot({ path: `${out}home-full.png`, fullPage: true });
await page.click('[data-key=tab-crew]');
await page.screenshot({ path: `${out}home-crew.png`, fullPage: true });
await page.click('[data-key=tab-train]');
await page.screenshot({ path: `${out}home-train.png` });
await page.click('[data-key=tab-go]');
await page.click('[data-key=slot-1]');
await page.screenshot({ path: `${out}home-picker.png` });
await page.keyboard.press('Escape');

const PARTIES = { '1-2': [3, 4, 5], '1-3': [6, 7, 8], '2-3': [9, 10, 11], '3-1': [12, 13, 14], '3-3': [5, 13, 10] };
for (const [stage, idx] of Object.entries(PARTIES)) {
  await page.evaluate((party) => {
    const k = window.__nightfold.keeper;
    k.progress = { ...k.progress, party };
  }, idx.map((i) => HEROES[i].def.id));
  await page.click(`[data-key="stage-${stage}"]`);
  await page.click('#start');
  await page.waitForSelector('.field canvas');
  await page.waitForFunction(() => window.__nightfold.session.state.tick > 10);
  for (const k of ['q', 'w']) await page.keyboard.press(k);
  await page.evaluate(() => {
    const s = window.__nightfold.session.state;
    s.heroX = 77;
    for (const u of s.soldiers) u.x = 76;
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const s = window.__nightfold.session.state;
    s.boss.slamNextTick = s.tick + 70;
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(650);
  await page.keyboard.press('2');
  await page.keyboard.press('Space');
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${out}stage-${stage}-a.png` });
  await page.keyboard.press('3');
  await page.keyboard.press('Space');
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${out}stage-${stage}-b.png` });
  await page.keyboard.press('Escape');
  await page.click('text=처음으로');
}
await browser.close();
await server.close();
