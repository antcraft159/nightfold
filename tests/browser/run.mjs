// 실제 브라우저에서 키보드와 터치를 보낸다: npm run test:browser [chrome|webkit|firefox]
// 터치는 기기 에뮬레이션이며 실제 휴대폰 시험을 대신하지 않는다.
import { mkdirSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { createServer } from 'vite';

const which = process.argv[2] ?? 'chrome';
const out = new URL('./output/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' });
await server.listen();
const { playBot } = await server.ssrLoadModule('/tests/unit/bot.ts');
const browser =
  which === 'webkit' ? await webkit.launch() : which === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '통과' : '실패'}  ${name}${detail === '' ? '' : `  (${detail})`}`);
};
async function open(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('request', (r) => !/^(http:\/\/localhost:5198|data:|blob:)/.test(r.url()) && page.problems.push(`외부 요청 ${r.url()}`));
  await page.goto('http://localhost:5198/');
  return page;
}
const read = (page) =>
  page.evaluate(() => {
    const n = window.__nightfold.session;
    const { data, events, pending, ...s } = n.state;
    return { ...s, paused: n.paused };
  });
const ready = (page) => page.waitForFunction(() => window.__nightfold.session?.state.tick > 5);
/** 장면을 거치지 않고 게임 시간을 앞당긴다. 규칙은 실제 전투 함수를 그대로 쓴다. */
const skipTo = (page, sec) =>
  page.evaluate((t) => {
    const n = window.__nightfold.session;
    while (!n.over && n.state.tick < t * 60) n.advance(1000 / 60);
  }, sec);
const dialog = (page) => page.locator('.overlay .sheet h2').textContent();

try {
  // ── 키보드
  const pc = await open({ viewport: { width: 1280, height: 800 } });
  await pc.click('#start');
  await ready(pc);
  await pc.keyboard.down('ArrowRight');
  await pc.waitForTimeout(300);
  await pc.keyboard.up('ArrowRight');
  await pc.waitForTimeout(60);
  const a = await read(pc);
  await pc.waitForTimeout(200);
  const b = await read(pc);
  check('방향키를 누르면 움직이고 떼면 멈춘다', a.heroX > 6.5 && a.heroX === b.heroX, `${a.heroX.toFixed(2)}m`);

  await pc.keyboard.down('KeyD');
  await pc.waitForTimeout(150);
  await pc.evaluate(() => window.dispatchEvent(new Event('blur')));
  const c = await read(pc);
  await pc.waitForTimeout(200);
  const d = await read(pc);
  check('창 포커스를 잃으면 정지하고 시간도 멈춘다', d.paused && c.tick === d.tick, await dialog(pc));
  await pc.click('text=계속하기');
  await pc.waitForTimeout(250);
  const e = await read(pc);
  check('계속하기 뒤 키를 다시 누르기 전에는 움직이지 않는다', !e.paused && e.tick > d.tick && e.heroX === d.heroX);
  await pc.keyboard.up('KeyD');

  await pc.keyboard.press('Escape');
  const f = await read(pc);
  await pc.keyboard.press('Escape');
  const g = await read(pc);
  check('Esc 로 멈추고 다시 이어진다', f.paused && !g.paused);

  // 완주: 조작기가 고른 명령을 실제 키 입력으로 보낸다.
  const held = new Set();
  const hold = async (key, on) => {
    if (on === held.has(key)) return;
    on ? held.add(key) : held.delete(key);
    await (on ? pc.keyboard.down(key) : pc.keyboard.up(key));
  };
  const K = { shield: 'q', ranged: 'w', siege: 'e' };
  let shot = false;
  let cutterBeforeUnlock = null;
  for (;;) {
    const s = await read(pc);
    if (s.outcome !== 'running') break;
    if (s.paused) throw new Error('완주 중 뜻밖의 일시정지');
    if (s.cutterLocked) cutterBeforeUnlock = s.cutterHp;
    const { data } = await pc.evaluate(() => ({ data: window.__nightfold.session.state.data }));
    const cmd = playBot({ ...s, data });
    await hold('ArrowLeft', cmd.move === -1);
    await hold('ArrowRight', cmd.move === 1);
    if (cmd.swap !== null) await pc.keyboard.press(String(cmd.swap + 1));
    for (const k of cmd.summon) await pc.keyboard.press(K[k]);
    if (cmd.skill) await pc.keyboard.press('Space');
    if (!shot && s.boss && s.enemies.some((v) => v.kind === 'warden' && Math.abs(v.x - s.heroX) < 3)) {
      shot = true;
      await pc.screenshot({ path: `${out}${which}-boss-fight.png` });
    }
    await pc.waitForTimeout(25);
  }
  for (const k of [...held]) await hold(k, false);
  const won = await read(pc);
  await pc.waitForSelector('.overlay .sheet h2');
  await pc.screenshot({ path: `${out}${which}-win.png` });
  check('키보드만으로 완주해 이긴다', won.outcome === 'won', `${(won.tick / 60).toFixed(1)}초, ${await dialog(pc)}`);
  check('파수꾼 처치 전 재단기 피해 0', cutterBeforeUnlock === 4500);

  await pc.click('text=다시 시작');
  await pc.waitForFunction(() => window.__nightfold.session.state.tick < 60);
  const r = await read(pc);
  check('승리 뒤 다시 시작하면 처음 상태', r.heroX === 6 && r.soldiers.length === 0 && r.baseHp === 6000 && r.cutterLocked && r.heroes.every((h) => h.skillReadyTick === 0));

  await skipTo(pc, 239);
  await pc.waitForFunction(() => document.querySelector('.overlay:not([hidden]) .lost'));
  await pc.screenshot({ path: `${out}${which}-lose.png` });
  check('무입력 4분이면 시간 초과로 진다', (await read(pc)).loseReason === 'timeout', (await pc.locator('.cause').textContent()) ?? '');
  await pc.click('text=다시 시작');
  await pc.waitForFunction(() => window.__nightfold.session.state.tick < 60);
  check('패배 뒤 다시 시작', (await read(pc)).outcome === 'running');

  // 부하: 병사 12, 적 40, 투사체 80
  if (which === 'chrome') {
    const ms = await pc.evaluate(async () => {
      const n = window.__nightfold.session;
      const s = n.state;
      const enemy = (i) => ({ id: 5000 + i, kind: ['scout', 'block', 'rush', 'scout'][i % 4], x: 18 + (i % 20), hp: 1e6, maxHp: 1e6, def: 10, shield: { amount: 0, until: 0 }, dir: -1, stunUntil: 0, defDown: 0, defDownUntil: 0, flying: false, attackReadyTick: 0, recoverUntil: 1e9, inkUntil: 1e9, slowUntil: 0, slowAmount: 0, heldBy: null });
      for (let i = 0; i < 40; i++) s.enemies.push(enemy(i));
      for (let i = 0; i < 12; i++) s.soldiers.push({ id: 6000 + i, kind: ['shield', 'ranged', 'siege'][i % 3], x: 8 + i, hp: 1e6, maxHp: 1e6, shield: { amount: 0, until: 0 }, attackReadyTick: 0, nextShotBonus: 0, huskBurst: null });
      const advance = n.advance.bind(n);
      n.advance = (d) => [...advance(d), ...Array.from({ length: 8 }, (_, i) => ({ type: 'attack', by: 'soldier', id: 1, kind: 'siege', fromX: 6 + i, toX: 30 - i }))];
      const frames = [];
      let last = performance.now();
      while (frames.length < 300) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        frames.push(now - last);
        last = now;
      }
      return frames.slice(30).sort((x, y) => x - y);
    });
    await pc.screenshot({ path: `${out}${which}-stress.png` });
    const med = ms[ms.length >> 1];
    const p95 = ms[Math.floor(ms.length * 0.95)];
    check('병사 12·적 40·투사체 80에서 60화면', med < 17.5 && p95 < 20, `중앙값 ${med.toFixed(1)}ms, 95% ${p95.toFixed(1)}ms`);
  }
  check('PC 화면 오류와 외부 요청 없음', pc.problems.length === 0, pc.problems.join(' / '));
  await pc.context().close();

  // ── 터치 (에뮬레이션)
  if (which !== 'firefox') {
    for (const [w, h] of [[568, 320], [667, 375], [844, 390], [1180, 820]]) {
      const p = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await p.tap('#start');
      await ready(p);
      const bad = await p.evaluate(() => {
        const stage = document.querySelector('.stage').getBoundingClientRect();
        const list = [...document.querySelectorAll('.stage button')].map((b) => [b.ariaLabel, b.getBoundingClientRect()]);
        const out = list.filter(([, r]) => r.width < 47.99 || r.height < 47.99 || r.right > stage.right + 1 || r.bottom > stage.bottom + 1).map(([n, r]) => `${n} ${r.width.toFixed(0)}×${r.height.toFixed(0)}`);
        list.forEach(([n, r], i) => list.slice(i + 1).forEach(([m, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1 && out.push(`${n}/${m} 겹침`)));
        return out;
      });
      check(`${w}×${h} 터치 버튼 48px 이상, 넘침·겹침 없음`, bad.length === 0, bad.join(', '));
      await p.screenshot({ path: `${out}${which}-touch-${w}.png` });
      await p.context().close();
    }
  }
  if (which === 'chrome') {
    const ph = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ph.tap('#start');
    await ready(ph);
    await ph.evaluate(() => {
      window.__pointerLog = [];
      for (const t of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(t, () => window.__pointerLog.push(t), true);
    });
    const cdp = await ph.context().newCDPSession(ph);
    const at = async (act, id) => {
      const q = await ph.locator(`[data-act=${act}]`).boundingBox();
      return { x: q.x + q.width / 2, y: q.y + q.height / 2, id };
    };
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const right = await at('right', 1);
    const skill = await at('skill', 2);
    await touch('touchStart', [right]);
    await ph.waitForTimeout(200);
    await touch('touchStart', [right, skill]);
    await ph.waitForTimeout(200);
    const m1 = await read(ph);
    // touchEnd 에 적은 점만 떼어진다. 여기서는 기술 손가락만 뗀다.
    await touch('touchEnd', [skill]);
    await ph.waitForTimeout(100);
    const m2 = await read(ph);
    await ph.waitForTimeout(300);
    const m2b = await read(ph);
    const log = await ph.evaluate(() => window.__pointerLog);
    check('이동을 누른 채 다른 손가락으로 기술', m1.chain?.slots.length === 1 && m1.heroX > 6.5);
    check('기술 손가락을 떼도 이동은 계속된다', log.filter((t) => t === 'pointerup').length === 1 && m2b.heroX - m2.heroX > 1.2, `${m2.heroX.toFixed(1)} → ${m2b.heroX.toFixed(1)}m, ${log.join(' ')}`);
    await touch('touchMove', [{ ...right, x: right.x + 10, y: 40 }]);
    await ph.waitForTimeout(100);
    const m2c = await read(ph);
    check('손가락이 버튼 밖으로 나가도 떼기 전에는 이동', m2c.heroX > m2b.heroX);
    await touch('touchEnd', []);
    await ph.waitForTimeout(80);
    const m3 = await read(ph);
    await ph.waitForTimeout(200);
    check('버튼 밖에서 손을 떼면 멈춘다', (await read(ph)).heroX === m3.heroX);
    await touch('touchStart', [await at('left', 3)]);
    await ph.waitForTimeout(120);
    await touch('touchCancel', []);
    await ph.waitForTimeout(80);
    const m4 = await read(ph);
    await ph.waitForTimeout(200);
    check('터치가 취소되면 멈춘다', m4.heroX < m3.heroX && (await read(ph)).heroX === m4.heroX);
    await ph.tap('[data-act=swap2]');
    await ph.tap('[data-act=shield]');
    await ph.waitForTimeout(100);
    const m5 = await read(ph);
    check('터치로 교대와 소환', m5.active === 2 && m5.soldiers.length === 1);
    await ph.setViewportSize({ width: 390, height: 844 });
    await ph.waitForTimeout(250);
    check('세로로 돌리면 정지하고 안내한다', (await read(ph)).paused && (await dialog(ph)).includes('가로'));
    await ph.setViewportSize({ width: 844, height: 390 });
    await ph.waitForTimeout(250);
    await ph.tap('text=계속하기');
    await ph.waitForTimeout(100);
    check('가로로 되돌리면 이어 할 수 있다', !(await read(ph)).paused);
    await ph.tap('.chips button:last-child');
    await ph.tap('text=처음으로');
    await ph.tap('#start');
    await ready(ph);
    check('처음으로 나갔다 다시 시작', (await ph.locator('canvas').count()) >= 1 && ph.problems.length === 0, ph.problems.join(' / '));
  }
} catch (err) {
  failed++;
  console.error(err);
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed}건 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
