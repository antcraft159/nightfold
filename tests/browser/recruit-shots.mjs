// 합류 대원 40명의 초상과 전투 연출을 눈으로 확인한다: node tests/browser/recruit-shots.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const out = new URL('./output/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' });
await server.listen();
const { HEROES, CORE_COUNT } = await server.ssrLoadModule('/src/data/heroes.ts');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 4200 } });
const problems = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(e.message));
await page.goto('http://localhost:5198/');
await page.waitForSelector('#start');
await page.evaluate((ids) => {
  const k = window.__nightfold.keeper;
  k.progress = { ...k.progress, unlocked: ids, cleared: ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3'], points: 12 };
  k.onChange();
}, HEROES.map((h) => h.def.id));
await page.click('[data-key=tab-crew]');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}recruits-crew.png`, fullPage: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.click('[data-key=tab-go]');

// 합류 대원을 셋씩 세워 기술과 마무리를 모두 한 번씩 쓴다.
const ids = HEROES.slice(CORE_COUNT).map((h) => h.def.id);
let shot = 0;
for (let i = 0; i < ids.length; i += 3) {
  const party = [ids[i], ids[(i + 1) % ids.length], ids[(i + 2) % ids.length]];
  await page.evaluate((p) => {
    const k = window.__nightfold.keeper;
    k.progress = { ...k.progress, party: p };
  }, party);
  await page.click('[data-key="stage-3-1"]');
  await page.click('#start');
  await page.waitForSelector('.field canvas');
  await page.waitForFunction(() => window.__nightfold.session.state.tick > 10);
  for (const k of ['q', 'w', 'q']) await page.keyboard.press(k);
  await page.evaluate(() => {
    const s = window.__nightfold.session.state;
    s.command = 100;
    s.heroX = 30;
    s.baseHp -= 300;
    for (const u of s.soldiers) {
      u.x = 31;
      u.hp -= 200;
    }
    for (const h of s.heroes) h.hp -= 300;
  });
  await page.waitForFunction(() => window.__nightfold.session.state.enemies.some((e) => Math.abs(e.x - window.__nightfold.session.state.heroX) < 6), null, { timeout: 30000 });
  const used = [];
  for (const k of ['1', '2', '3']) {
    await page.keyboard.press(k);
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
    used.push(await page.evaluate(() => window.__nightfold.session.state.chain?.slots.length ?? 0));
    if (shot < 6 && k !== '1') await page.screenshot({ path: `${out}recruits-battle-${shot++}.png` });
  }
  console.log(party.join(' '), '연계', used.join(','));
  await page.keyboard.press('Escape');
  await page.click('text=처음으로');
}
console.log(problems.length ? `콘솔 문제 ${problems.length}건: ${problems.slice(0, 5).join(' | ')}` : '콘솔 문제 없음');
await browser.close();
await server.close();
process.exit(problems.length ? 1 : 0);
