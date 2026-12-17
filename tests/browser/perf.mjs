// 자산 해제와 저사양 확인: node tests/browser/perf.mjs
// CPU 감속은 개발자 도구의 흉내이며 실제 저가 기기를 대신하지 않는다.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5194, strictPort: true }, logLevel: 'error' });
await server.listen();
const { HEROES } = await server.ssrLoadModule('/src/data/heroes.ts');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '통과' : '실패'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const problems = [];
const open = async (opts) => {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  await page.goto('http://localhost:5194/');
  await page.waitForSelector('#start');
  await page.waitForTimeout(200);
  await page.evaluate((ids) => {
    const k = window.__nightfold.keeper;
    k.progress = { ...k.progress, unlocked: ids, cleared: ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3'] };
    k.onChange();
  }, HEROES.map((h) => h.def.id));
  return page;
};
const start = async (page, stage) => {
  await page.click(`[data-key="stage-${stage}"]`);
  await page.click('#start');
  await page.waitForFunction(() => window.__nightfold.session?.state.tick > 3);
};
const textures = (page) =>
  page.evaluate(() => {
    const t = window.__nightfold.battle.view.textures();
    return { count: t.length, mb: t.reduce((n, v) => n + v.w * v.h * 4, 0) / 1048576, names: t.map((v) => v.key) };
  });

try {
  const pc = await open({ viewport: { width: 1280, height: 800 } });
  await pc.click('[data-key=tab-crew]');
  await pc.waitForTimeout(200);
  const top = await pc.evaluate(() => window.__nightfold.home.portraits.drawn);
  await pc.setViewportSize({ width: 480, height: 500 });
  await pc.waitForTimeout(300);
  const small = await pc.evaluate(() => window.__nightfold.home.portraits.drawn);
  await pc.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await pc.waitForTimeout(300);
  const end = await pc.evaluate(() => [window.__nightfold.home.portraits.drawn, [...document.querySelectorAll('.row-card canvas')].at(-1).width, document.querySelector('.row-card canvas').width]);
  check('화면 밖 초상은 그리지 않고 지나가면 비운다', small < 15 && end[0] < 15 && end[1] > 0 && end[2] === 0, `15명 가운데 ${small}명, 끝으로 내리면 ${end[0]}명`);
  await pc.setViewportSize({ width: 1280, height: 800 });
  await pc.click('[data-key=tab-go]');

  await start(pc, '2-3');
  const t0 = await textures(pc);
  check('전투를 시작할 때 아직 안 나온 그림은 만들지 않는다', !t0.names.some((n) => ['seedvault', 'flyer', 'wall', 'nalgeop', 'gun'].includes(n)), `${t0.count}장, ${t0.mb.toFixed(1)}MB`);
  // 보스를 불렀다가 치운 뒤 15초가 지나면 그림이 내려간다.
  await pc.evaluate(() => (window.__nightfold.session.state.heroX = 76));
  await pc.waitForFunction(() => window.__nightfold.session.state.boss);
  await pc.waitForTimeout(300);
  const t1 = await textures(pc);
  await pc.evaluate(() => {
    const s = window.__nightfold.session.state;
    for (const e of s.enemies) e.hp = 0;
    s.enemies.length = 0;
    s.boss = null;
    s.heroX = 6;
  });
  await pc.waitForTimeout(21000);
  const t2 = await textures(pc);
  check('쓰러진 보스의 그림은 내려간다', t1.names.includes('seedvault') && !t2.names.includes('seedvault'), `${t1.count}장 → ${t2.count}장`);
  await pc.keyboard.press('Escape');
  await pc.click('.overlay >> text=처음으로');

  const heap = [];
  for (let i = 0; i < 12; i++) {
    await start(pc, ['1-1', '1-3', '2-3', '3-3'][i % 4]);
    await pc.waitForTimeout(250);
    await pc.keyboard.press('Escape');
    await pc.click('.overlay >> text=처음으로');
    await pc.waitForTimeout(250);
    heap.push(await pc.evaluate(() => {
      gc();
      return performance.memory.usedJSHeapSize / 1048576;
    }));
  }
  const grow = heap.at(-1) - heap[3];
  check('전투를 12번 드나들어도 메모리가 계속 늘지 않는다', grow < 6 && (await pc.locator('.field canvas').count()) === 0, `4번째 ${heap[3].toFixed(1)}MB, 12번째 ${heap.at(-1).toFixed(1)}MB`);
  await pc.context().close();

  let base = 1;
  // 느린 기기 흉내: 병사 12, 적 40, 투사체 80
  for (const [rate, light] of [[1, false], [4, false], [6, false], [6, true]]) {
    const p = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.evaluate((on) => (window.__nightfold.settings.light = on), light);
    await start(p, '3-3');
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const r = await p.evaluate(async () => {
      const n = window.__nightfold.session;
      const s = n.state;
      const shield = () => ({ amount: 0, until: 0 });
      for (let i = 0; i < 40; i++) s.enemies.push({ id: 5000 + i, kind: ['scout', 'block', 'rush', 'flyer'][i % 4], x: 18 + (i % 20), hp: 1e6, maxHp: 1e6, def: 10, flying: i % 4 === 3, shield: shield(), dir: -1, stunUntil: 0, defDown: 0, defDownUntil: 0, attackReadyTick: 0, recoverUntil: 1e9, inkUntil: 1e9, slowUntil: 0, slowAmount: 0, heldBy: null });
      for (let i = 0; i < 12; i++) s.soldiers.push({ id: 6000 + i, kind: ['shield', 'ranged', 'siege'][i % 3], x: 8 + i, hp: 1e6, maxHp: 1e6, shield: shield(), attackReadyTick: 0, nextShotBonus: 0, huskBurst: null });
      const advance = n.advance.bind(n);
      n.advance = (d) => [...advance(d), ...Array.from({ length: 8 }, (_, i) => ({ type: 'attack', by: 'soldier', id: 1, kind: 'siege', fromX: 6 + i, toX: 30 - i }))];
      const c0 = performance.now();
      let x = 0;
      for (let i = 0; i < 2e6; i++) x += Math.sqrt(i);
      const calc = performance.now() - c0 + (x < 0 ? 1 : 0);
      const frames = [];
      let last = performance.now();
      const tick0 = s.tick;
      const t0 = last;
      while (last - t0 < 10000) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        frames.push(now - last);
        last = now;
      }
      const tail = frames.slice(frames.length >> 1).sort((a, b) => a - b);
      return { calc, med: tail[tail.length >> 1], p95: tail[Math.floor(tail.length * 0.95)], speed: (s.tick - tick0) / 60 / ((last - t0) / 1000), width: document.querySelector('.field canvas').width, paused: n.paused };
    });
    if (rate === 1) base = r.calc;
    const note = `중앙값 ${r.med.toFixed(1)}ms, 95% ${r.p95.toFixed(1)}ms, 게임 속도 ${(r.speed * 100).toFixed(0)}%, 그림 너비 ${r.width}px, 계산 ${(r.calc / base).toFixed(1)}배 느림`;
    check(`CPU ${rate}배 느리게${light ? ', 가벼운 화면' : ''}: 30화면 이상`, r.med <= 34 && !r.paused, note);
    await p.context().close();
  }
  // 매 화면 45ms 를 태워 자동 저하를 일으킨다.
  const slow = await open({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await start(slow, '1-1');
  const before = await slow.evaluate(() => document.querySelector('.field canvas').width);
  const after = await slow.evaluate(async () => {
    const burn = setInterval(() => {}, 1e6);
    const n = window.__nightfold.session;
    const adv = n.advance.bind(n);
    n.advance = (d) => {
      const t = performance.now();
      while (performance.now() - t < 45);
      return adv(d);
    };
    const tick0 = n.state.tick;
    const t0 = performance.now();
    await new Promise((ok) => setTimeout(ok, 12000));
    clearInterval(burn);
    return { width: document.querySelector('.field canvas').width, speed: (n.state.tick - tick0) / 60 / ((performance.now() - t0) / 1000), paused: n.paused };
  });
  check('계속 느리면 해상도를 스스로 낮추고 게임 속도는 지킨다', after.width <= 960 && after.width < before && after.speed > 0.95 && !after.paused, `${before}px → ${after.width}px, 게임 속도 ${(after.speed * 100).toFixed(0)}%`);
  await slow.screenshot({ path: new URL('./output/perf-light.png', import.meta.url).pathname });
  await slow.context().close();
  check('콘솔 오류·경고 없음', problems.length === 0, [...new Set(problems)].slice(0, 4).join(' / '));
} catch (err) {
  failed++;
  console.error(err, problems.slice(0, 4));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed}건 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
