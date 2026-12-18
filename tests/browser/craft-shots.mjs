// 새 대원 100명의 초상과 전투 모습을 눈으로 확인한다: node tests/browser/craft-shots.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const out = new URL('./output/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5197, strictPort: true }, logLevel: 'error' });
await server.listen();
const { CRAFTS } = await server.ssrLoadModule('/src/data/crafts.ts');
const { STARTERS } = await server.ssrLoadModule('/src/data/heroes.ts');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const problems = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(e.message));
try {
  await page.goto('http://localhost:5197/');
  await page.waitForSelector('#start');
  // 형태 10종이 한 번씩 보이도록 앞의 30명만 명단에 올린다.
  const ids = CRAFTS.map((c) => c.id);
  await page.evaluate((u) => {
    const k = window.__nightfold.keeper;
    k.progress = { ...k.progress, unlocked: u, cleared: ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3'] };
    k.onChange();
  }, [...STARTERS, ...ids]);
  await page.click('[data-key=tab-crew]');
  await page.waitForTimeout(400);
  const first = page.locator('.row-card').nth(3);
  await first.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}crafts-crew.png` });
  await page.click('[data-key=tab-go]');
  for (let n = 0; n < 4; n++) {
    const party = [ids[n * 7], ids[n * 7 + 31], ids[n * 7 + 62]];
    await page.evaluate((p) => {
      const k = window.__nightfold.keeper;
      k.progress = { ...k.progress, party: p };
    }, party);
    await page.click('[data-key="stage-2-1"]');
    await page.click('#start');
    await page.waitForSelector('.field canvas');
    await page.waitForFunction(() => window.__nightfold.session.state.tick > 10);
    for (const k of ['q', 'w']) await page.keyboard.press(k);
    await page.evaluate(() => {
      const s = window.__nightfold.session.state;
      s.command = 100;
      s.heroX = 30;
    });
    await page.waitForFunction(() => window.__nightfold.session.state.enemies.some((e) => Math.abs(e.x - window.__nightfold.session.state.heroX) < 4), null, { timeout: 40000 });
    for (const k of ['1', '2', '3']) {
      await page.keyboard.press(k);
      await page.waitForTimeout(650);
      await page.keyboard.press('Space');
      await page.waitForTimeout(250);
    }
    await page.screenshot({ path: `${out}crafts-battle-${n}.png` });
    await page.keyboard.press('Escape');
    await page.click('.overlay >> text=처음으로');
    await page.waitForSelector('#start');
  }
  console.log(problems.length ? `콘솔 문제: ${problems.slice(0, 5).join(' / ')}` : '콘솔 문제 없음');
} finally {
  await browser.close();
  await server.close();
}
