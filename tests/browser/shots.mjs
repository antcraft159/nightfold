// 눈으로 확인할 화면을 찍는다: node tests/browser/shots.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const out = new URL('./output/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const url = 'http://localhost:5199/';
async function open(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[콘솔]', m.text()));
  page.on('pageerror', (e) => console.log('[오류]', e.message));
  await page.goto(url);
  return page;
}
/** 게임 시간으로 sec 초까지 기다린다. */
const until = (page, sec) => page.waitForFunction((t) => window.__nightfold.session.state.tick >= t * 60, sec, { timeout: 120000 });
try {
  const pc = await open({ viewport: { width: 1280, height: 800 } });
  await pc.screenshot({ path: `${out}pc-home.png`, fullPage: true });
  await pc.click('#start');
  await pc.waitForSelector('.field canvas');
  await until(pc, 1);
  await pc.keyboard.press('q');
  await pc.keyboard.press('w');
  await until(pc, 2);
  await pc.screenshot({ path: `${out}pc-start.png` });
  await pc.keyboard.down('ArrowRight');
  await pc.waitForFunction(() => window.__nightfold.session.state.heroX > 27);
  await pc.keyboard.up('ArrowRight');
  await until(pc, 12.4);
  await pc.keyboard.press('Space');
  await pc.waitForTimeout(250);
  await pc.screenshot({ path: `${out}pc-ink.png` });
  await pc.waitForTimeout(500);
  await pc.keyboard.press('2');
  await pc.keyboard.press('Space');
  await pc.waitForTimeout(600);
  await pc.screenshot({ path: `${out}pc-fold-preview.png` });
  await pc.waitForTimeout(150);
  await pc.keyboard.press('3');
  await pc.keyboard.press('Space');
  await pc.waitForTimeout(170);
  await pc.screenshot({ path: `${out}pc-fold.png` });
  await pc.keyboard.press('Escape');
  await pc.waitForTimeout(100);
  await pc.screenshot({ path: `${out}pc-pause.png` });

  const ph = await open({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ph.tap('#start');
  await ph.waitForSelector('.field canvas');
  await until(ph, 1);
  await ph.tap('[data-act=shield]');
  // 보스 장면은 시험 통로로 위치만 옮겨 앞당긴다.
  await ph.evaluate(() => { window.__nightfold.session.state.heroX = 80; });
  await ph.waitForFunction(() => window.__nightfold.session.state.boss?.slamLandTick != null, null, { timeout: 60000 });
  await ph.waitForTimeout(700);
  await ph.screenshot({ path: `${out}phone-boss.png` });
  await ph.setViewportSize({ width: 375, height: 667 });
  await ph.waitForTimeout(300);
  await ph.screenshot({ path: `${out}phone-portrait.png` });
} finally {
  await browser.close();
  await server.close();
}
