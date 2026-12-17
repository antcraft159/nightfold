// 화면 전체를 무작위로 누르고 두드린다: node tests/browser/monkey.mjs [chrome|webkit] [씨앗] [걸음]
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'vite';

const [which = 'chrome', seed = '1', steps = '700'] = process.argv.slice(2);
const server = await createServer({ server: { port: 5189, strictPort: true }, logLevel: 'error' });
await server.listen();
const { HEROES } = await server.ssrLoadModule('/src/data/heroes.ts');
const { STAGES } = await server.ssrLoadModule('/src/data/stages.ts');
const { parseProgress, newProgress, applyResult } = await server.ssrLoadModule('/src/core/progress.ts');
const browser = which === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
let a = Number(seed);
const r = () => {
  a = (a * 1664525 + 1013904223) % 4294967296;
  return a / 4294967296;
};
const pick = (v) => v[Math.floor(r() * v.length)];
const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, acceptDownloads: true });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.stack?.split('\n').slice(0, 4).join(' ') ?? e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
await page.goto('http://localhost:5189/');
await page.waitForSelector('#start');
await page.waitForTimeout(200);
// 홀수 씨앗은 모든 골목과 대원이 열린 상태에서 시작한다.
if (Number(seed) % 2) {
  let full = newProgress();
  for (const round of [1, 2]) for (const s of STAGES) full = applyResult(full, { resultId: `${round}${s.id}`, stageId: s.id, won: true, baseFraction: 1 }).progress;
  await page.evaluate((p) => window.__nightfold.keeper.replace(p), full);
}
const log = [];
const count = {};
let battles = 0;
const KEYS = ['ArrowLeft', 'ArrowRight', 'a', 'd', '1', '2', '3', 'Space', 'q', 'w', 'e', 'Escape', 'Enter', 'Tab'];
const SIZES = [[1100, 700], [1280, 800], [700, 400], [530, 300], [545, 310], [844, 390], [420, 800]];
try {
  for (let i = 0; i < Number(steps) && !problems.length; i++) {
    const inBattle = (await page.locator('.battle').count()) > 0;
    const roll = r();
    let what = '';
    if (roll < 0.04) {
      const [w, h] = pick(SIZES);
      what = `크기 ${w}×${h}`;
      await page.setViewportSize({ width: w, height: h });
    } else if (roll < 0.06) {
      what = '포커스 상실';
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    } else if (inBattle && roll < 0.5) {
      const k = pick(KEYS);
      what = `키 ${k}`;
      await page.keyboard.down(k);
      if (r() < 0.7) await page.keyboard.up(k);
    } else if (inBattle && roll < 0.56) {
      // 긴 전투를 앞당긴다. 규칙은 실제 전투 함수 그대로다.
      what = '20초 진행';
      await page.evaluate(() => {
        const n = window.__nightfold.session;
        const real = n.advance.bind(n);
        n.advance = () => {
          n.advance = real;
          const out = [];
          for (let j = 0; j < 1200 && !n.over; j++) out.push(...real(1000 / 60));
          return out;
        };
      });
    } else if (inBattle && roll < 0.58) {
      what = '승리 직전으로';
      await page.evaluate(() => {
        const s = window.__nightfold.session.state;
        if (s.outcome !== 'running') return;
        s.cutterLocked = false;
        s.cutterHp = 1;
        s.heroX = 98;
      });
    } else {
      const n = await page.evaluate(() => {
        const top = document.querySelector('dialog[open]') ?? document.querySelector('.overlay:not([hidden])') ?? document;
        window.__buttons = [...top.querySelectorAll('button:not([disabled]), input[type=checkbox], select')].filter((b) => b.offsetParent && b.innerText !== '가져오기' && b.innerText !== '새로고침' && b.innerText !== '지우고 새로 시작');
        return window.__buttons.length;
      });
      if (n) {
        const j = Math.floor(r() * n);
        const h = await page.evaluateHandle((k) => window.__buttons[k], j);
        what = `누름 ${(await h.evaluate((b) => b?.innerText || b?.ariaLabel || b?.tagName)).split('\n').slice(0, 2).join(' ')}`;
        await h.click({ timeout: 1500, force: true }).catch(() => {});
      }
    }
    log.push(what);
    count[what.split(' ')[0]] = (count[what.split(' ')[0]] ?? 0) + 1;
    if (r() < 0.3) await page.waitForTimeout(Math.floor(r() * 120));
    const s = await page.evaluate(() => {
      const app = window.__nightfold;
      const n = app.session;
      return {
        p: app.keeper.progress,
        canvas: document.querySelectorAll('.field canvas').length,
        battle: document.querySelectorAll('.battle').length,
        home: document.querySelectorAll('.home').length,
        // 창이 떠 있는데 전투가 흐르면 안 된다.
        leak: !!n && !n.paused && !n.over && !!app.battle?.view && (!!document.querySelector('dialog[open]') || !app.battle.overlay.hidden),
      };
    });
    parseProgress(s.p);
    if (s.canvas > 1 || s.battle + s.home !== 1) problems.push(`화면이 겹침 ${JSON.stringify({ c: s.canvas, b: s.battle, h: s.home })}`);
    if (s.leak) problems.push('창이 떠 있는데 전투가 진행됨');
    if (s.battle && !inBattle) battles++;
  }
  // 끝에는 깨끗이 돌아갈 수 있어야 한다.
  await page.evaluate(() => window.__nightfold.keeper.queue);
  const p = await page.evaluate(() => window.__nightfold.keeper.progress);
  await page.reload();
  await page.waitForSelector('#start');
  await page.waitForTimeout(250);
  const q = await page.evaluate(() => window.__nightfold.keeper.progress);
  if (JSON.stringify({ ...p, revision: 0 }) !== JSON.stringify({ ...q, revision: 0 })) problems.push('새로고침 뒤 기록이 다름');
  console.log(`${which} 씨앗 ${seed}: ${log.length}걸음, 전투 ${battles}번, 완료 ${q.cleared.length}곳, 대원 ${q.unlocked.length}/${HEROES.length}`, JSON.stringify(count));
} catch (e) {
  problems.push(e.stack ?? String(e));
}
if (problems.length) console.log('실패', problems.slice(0, 3), '\n마지막 동작:', log.slice(-12).join(' → '));
else console.log('통과');
await browser.close();
await server.close();
process.exit(problems.length ? 1 : 0);
