// 점검에서 찾은 화면·저장 버그의 회귀 시험: node tests/browser/regress.mjs [chrome|webkit]
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'vite';

const which = process.argv[2] ?? 'chrome';
const server = await createServer({ server: { port: 5190, strictPort: true }, logLevel: 'error' });
await server.listen();
const { newProgress, applyResult } = await server.ssrLoadModule('/src/core/progress.ts');
const { STAGES } = await server.ssrLoadModule('/src/data/stages.ts');
const browser = which === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '통과' : '실패'}  ${name}${detail === '' ? '' : `  (${detail})`}`);
};
/** 앞에서부터 n 곳을 정상 경로로 이긴 기록 */
const played = (n) => STAGES.slice(0, n).reduce((p, s, i) => applyResult(p, { resultId: `t${i}`, stageId: s.id, won: true, baseFraction: 1 }).progress, newProgress());
const problems = [];
const open = async (ctx) => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('http://localhost:5190/');
  await page.waitForSelector('#start');
  await page.waitForTimeout(250);
  return page;
};
const ctxOf = (w = 1280, h = 800, extra = {}) => browser.newContext({ viewport: { width: w, height: h }, ...extra });
const give = (page, p) => page.evaluate((v) => window.__nightfold.keeper.replace(v), p);
const idle = (page) => page.evaluate(() => window.__nightfold.keeper.queue);
const progress = (page) => page.evaluate(() => window.__nightfold.keeper.progress);
const slot = (page, key, put) =>
  page.evaluate(async ([k, v]) => {
    const db = await new Promise((ok) => (indexedDB.open('nightfold', 1).onsuccess = (e) => ok(e.target.result)));
    const s = db.transaction('slots', 'readwrite').objectStore('slots');
    if (v) s.put(v, k);
    const r = await new Promise((ok) => (s.get(k).onsuccess = (e) => ok(e.target.result)));
    db.close();
    return r;
  }, [key, put]);
const start = async (page) => {
  await page.click('#start');
  await page.waitForFunction(() => window.__nightfold.session?.state.tick > 3);
};
const focused = (page) => page.evaluate(() => document.activeElement?.innerText ?? '');

try {
  // ── 기록을 잃지 않기
  let ctx = await ctxOf();
  let a = await open(ctx);
  await give(a, played(5));
  await a.click('[data-key=tab-save]');
  await a.focus('[data-key=save-2]');
  await a.keyboard.press('Enter');
  await a.waitForSelector('dialog.ask');
  const safe = await focused(a);
  await a.keyboard.press('Enter');
  await a.waitForSelector('dialog.ask', { state: 'detached' });
  check('초기화 창에서 Enter 를 두 번 눌러도 지워지지 않는다', safe === '그만두기' && (await progress(a)).cleared.length === 5, safe);

  // 초기화 뒤 잠긴 골목이 선택돼 있지 않다.
  await a.click('[data-key=tab-go]');
  await a.click('[data-key="stage-2-3"]');
  await a.click('[data-key=tab-save]');
  await a.click('[data-key=save-2]');
  await a.click('dialog.ask >> text=지우고 새로 시작');
  await a.waitForFunction(() => window.__nightfold.keeper.progress.cleared.length === 0);
  await idle(a);
  await a.click('[data-key=tab-go]');
  check('초기화하면 열린 골목으로 돌아간다', (await a.locator('.alley[aria-pressed=true] b').innerText()) === '1-1');

  // 다른 탭이 저장한 뒤의 초기화는 알려 준다.
  let b = await open(ctx);
  await give(a, played(4));
  await b.click('[data-key=tab-save]');
  await b.click('[data-key=save-2]');
  const warn = await b.locator('dialog.ask').innerText();
  check('다른 탭의 새 기록을 지우기 전에 알린다', warn.includes('다른 탭') && warn.includes('4곳'));
  await b.click('dialog.ask >> text=그만두기');
  await b.close();

  // 저장이 막힌 동안의 변경이 합칠 때 모두 남는다.
  await give(a, { ...played(6), points: 18 });
  b = await open(ctx);
  await a.evaluate(() => {
    const st = window.__nightfold.keeper.store;
    st.real = st.save;
    st.save = async () => ({ status: 'failed' });
  });
  await a.click('[data-key=tab-train]');
  await a.click('[data-key=train-근접]');
  await a.click('[data-key=train-제어]');
  await b.click('[data-key=tab-train]');
  await b.click('[data-key=train-방어]');
  await idle(b);
  await a.evaluate(() => (window.__nightfold.keeper.store.save = window.__nightfold.keeper.store.real));
  await a.click('[data-key=train-지원]');
  await a.waitForSelector('dialog.ask');
  await a.click('dialog.ask button.primary');
  await idle(a);
  const t = (await slot(a, 'current')).training;
  check('저장하지 못했던 변경까지 모두 합친다', ['근접', '제어', '방어', '지원'].every((r) => t[r] === 1), JSON.stringify(t));
  await b.close();

  // 맞지 않는 편성은 합칠 때 건너뛴다.
  const everyone = [1, 2].reduce((p, k) => STAGES.reduce((q, st, i) => applyResult(q, { resultId: `e${k}${i}`, stageId: st.id, won: true, baseFraction: 1 }).progress, p), newProgress());
  await give(a, everyone);
  b = await open(ctx);
  await give(a, newProgress());
  await b.click('[data-key="preset-보스 약점"]');
  await b.waitForSelector('dialog.ask');
  await b.click('dialog.ask button.primary');
  await idle(b);
  await b.reload();
  await b.waitForSelector('#start');
  await b.waitForTimeout(250);
  check('합친 기록은 언제나 다시 읽힌다', (await b.locator('dialog.ask').count()) === 0 && (await progress(b)).party[0] === 'NF-001-01');
  await b.close();

  // 저장이 실패한 가져오기는 회복한 뒤에도 가져온 기록으로 남는다.
  await give(a, played(5));
  await a.evaluate(() => {
    const st = window.__nightfold.keeper.store;
    st.real = st.save;
    st.save = async () => ({ status: 'failed' });
  });
  await give(a, { ...played(2), points: 30, revision: 1e9 });
  await a.evaluate(() => (window.__nightfold.keeper.store.save = window.__nightfold.keeper.store.real));
  await a.click('[data-key=tab-train]');
  await a.click('[data-key=train-근접]');
  await idle(a);
  const kept = await slot(a, 'current');
  check('가져오기가 한 번 실패해도 옛 기록으로 돌아가지 않는다', kept.cleared.length === 2 && kept.points === 27 && kept.revision < 1000 && (await a.locator('dialog.ask').count()) === 0, `${kept.cleared.length}곳 ${kept.points}점`);

  // 늦은 저장이 편성 창의 초상을 지우지 않는다.
  await a.click('[data-key=tab-go]');
  await a.click('[data-key=slot-0]');
  await a.waitForTimeout(150);
  await a.evaluate(() => window.__nightfold.home.render());
  await a.waitForTimeout(150);
  check('뒤에서 다시 그려도 편성 창의 초상이 남는다', await a.evaluate(() => [...document.querySelectorAll('.pick canvas')].every((v) => v.width > 0)));
  await a.keyboard.press('Escape');

  // 둘러보기는 아무것도 저장하지 않는다.
  const good = await slot(a, 'previous');
  await slot(a, 'current', { broken: true });
  await a.reload();
  await a.waitForSelector('dialog.ask');
  await a.click('dialog.ask >> text=저장하지 않고 둘러보기');
  for (const id of ['NF-008-01', 'NF-015-01']) await a.evaluate((v) => window.__nightfold.keeper.commit((p) => ({ ...p, party: [v, ...p.party.filter((x) => x !== v)] })), id);
  await idle(a);
  await a.waitForSelector('.warn');
  const still = [await slot(a, 'current'), await slot(a, 'previous')];
  check('둘러보기는 깨진 기록과 직전 기록을 건드리지 않는다', still[0].broken === true && still[1].revision === good.revision && (await a.locator('.warn').count()) === 1, `${JSON.stringify(still[0]).slice(0, 60)}, ${still[1].revision}/${good.revision}, 알림 ${await a.locator('.warn').count()}`);
  await ctx.close();

  // ── 전투 화면
  ctx = await ctxOf();
  a = await open(ctx);
  await start(a);
  await a.evaluate(() => {
    const s = window.__nightfold.session.state;
    s.cutterLocked = false;
    s.cutterHp = 1;
    s.boss = null;
    s.bossSpawned = true;
    s.enemies.length = 0;
    s.heroX = 98;
  });
  for (let i = 0; i < 25; i++) {
    await a.keyboard.press('Space');
    await a.waitForTimeout(80);
  }
  check('기술 키를 연타해도 결과 창이 넘어가지 않는다', (await a.locator('.overlay:not([hidden]) .gains').count()) === 1, await focused(a));
  await a.click('.overlay >> text=다시 시작');
  await a.waitForFunction(() => window.__nightfold.session.state.tick > 2 && window.__nightfold.session.state.tick < 200);
  await a.evaluate(() => {
    window.__nightfold.session.state.command = 100;
    document.querySelector('[data-act=shield]').click();
    document.querySelector('[data-act=swap2]').click();
    document.querySelector('[data-act=right]').click();
  });
  await a.waitForTimeout(250);
  const c = await a.evaluate(() => {
    const s = window.__nightfold.session.state;
    return [s.soldiers.length, s.active, s.heroX];
  });
  await a.waitForTimeout(400);
  const x1 = await a.evaluate(() => window.__nightfold.session.state.heroX);
  await a.waitForTimeout(150);
  check('보조 기기의 click 으로 소환·교대·이동이 된다', c[0] === 1 && c[1] === 2 && c[2] > 6.2 && x1 === (await a.evaluate(() => window.__nightfold.session.state.heroX)), c.join(', '));

  const walk = await a.evaluate(async () => {
    const s = window.__nightfold.session.state;
    const x0 = s.heroX;
    const go = document.querySelector('[data-act=right]');
    go.click();
    await new Promise((ok) => setTimeout(ok, 220));
    go.click();
    await new Promise((ok) => setTimeout(ok, 500));
    return s.heroX - x0;
  });
  check('click 이동을 이어 눌러도 끊기지 않는다', walk > 2.1, `${walk.toFixed(2)}m`);
  const downs = await a.evaluate(() => {
    const send = (type, act, pointerId) => document.querySelector(`[data-act=${act}]`).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, pointerType: 'touch' }));
    send('pointerdown', 'right', 11);
    send('pointerdown', 'skill', 12);
    send('pointerup', 'skill', 12);
    const left = [...document.querySelectorAll('.act.down')].map((v) => v.dataset.act);
    send('pointerup', 'right', 11);
    return [left.join(), document.querySelectorAll('.act.down').length];
  });
  check('한 손가락을 떼면 그 버튼의 눌림만 풀린다', downs[0] === 'right' && downs[1] === 0);
  await ctx.close();

  // 불러오는 중에 나갈 수 있고, 늦게 도착해도 전투가 되살아나지 않는다.
  ctx = await ctxOf();
  a = await open(ctx);
  let go;
  const gate = new Promise((ok) => (go = ok));
  await a.route('**/BattleScene*', async (r) => {
    await gate;
    await r.continue();
  });
  await a.click('#start');
  await a.click('.overlay >> text=처음으로');
  go();
  await a.waitForTimeout(800);
  check('불러오는 중에 나갈 수 있다', (await a.locator('#start').count()) === 1 && (await a.locator('.field canvas').count()) === 0);
  await start(a);
  check('나갔다가 다시 시작할 수 있다', true);
  await ctx.close();

  // 세로 안내에서 Esc
  ctx = await ctxOf(800, 600);
  a = await open(ctx);
  await start(a);
  await a.setViewportSize({ width: 600, height: 800 });
  await a.waitForTimeout(200);
  await a.keyboard.press('Escape');
  await a.waitForTimeout(150);
  check('세로 화면에서는 Esc 로 이어지지 않는다', await a.evaluate(() => window.__nightfold.session.paused));
  await a.setViewportSize({ width: 800, height: 600 });
  await a.waitForTimeout(200);
  await a.keyboard.press('Escape');
  check('가로로 돌리면 Esc 로 이어진다', await a.evaluate(() => !window.__nightfold.session.paused));
  await ctx.close();

  // 결과 창 위에 뜬 창을 닫아도 연타로 넘어가지 않는다.
  ctx = await ctxOf();
  a = await open(ctx);
  await start(a);
  b = await open(ctx);
  await give(b, { ...newProgress(), points: 9 });
  await b.close();
  await a.bringToFront();
  await a.evaluate(() => {
    const n = window.__nightfold.session;
    n.resume();
    Object.assign(n.state, { cutterLocked: false, cutterHp: 1, bossSpawned: true, heroX: 98 });
  });
  await a.waitForSelector('.overlay:not([hidden]) .gains');
  await a.waitForSelector('dialog.ask');
  for (let i = 0; i < 6; i++) {
    await a.keyboard.press('Space');
    await a.waitForTimeout(120);
  }
  check('충돌 창을 닫은 뒤에도 결과 창이 남는다', (await a.locator('.overlay:not([hidden]) .gains').count()) === 1 && (await a.locator('dialog.ask').count()) === 0, await focused(a));
  await ctx.close();

  // 넓고 낮은 창
  ctx = await ctxOf(1280, 800);
  a = await open(ctx);
  await start(a);
  const cut = [];
  for (const [w, h] of [[1000, 300], [844, 300], [667, 300], [900, 240], [427, 240]]) {
    await a.setViewportSize({ width: w, height: h });
    await a.waitForTimeout(150);
    // 보스 머리(논리 높이 172)까지는 보여야 한다.
    const top = await a.evaluate(() => {
      const f = document.querySelector('.field').getBoundingClientRect();
      const c = document.querySelector('.field canvas').getBoundingClientRect();
      return ((f.top - c.top) / c.height) * 476;
    });
    if (top > 172) cut.push(`${w}×${h} 위로 ${top.toFixed(0)}`);
  }
  check('넓고 낮은 창에서도 보스와 체력이 보인다', cut.length === 0, cut.join(', '));
  await ctx.close();

  // ── 아주 작은 화면
  for (const [w, h] of [[480, 320], [427, 240], [320, 256], [568, 320]]) {
    ctx = await ctxOf(w, h, { hasTouch: true, deviceScaleFactor: 2, ...(which === 'chrome' ? { isMobile: true } : {}) });
    a = await open(ctx);
    await start(a);
    const bad = await a.evaluate(() => {
      const list = [...document.querySelectorAll('.bottom button')].map((v) => [v.dataset.act, v.getBoundingClientRect()]);
      const out = list.filter(([, r]) => r.width < 47.9 || r.height < 47.9 || r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map(([n, r]) => `${n} ${r.width.toFixed(0)}×${r.height.toFixed(0)} 오른쪽 ${r.right.toFixed(0)} 아래 ${r.bottom.toFixed(0)}`);
      list.forEach(([n, r], i) => list.slice(i + 1).forEach(([m, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1 && out.push(`${n}/${m} 겹침`)));
      return out;
    });
    await a.screenshot({ path: new URL(`./output/${which}-mini-${w}.png`, import.meta.url).pathname });
    check(`${w}×${h} 전투 버튼이 잘리거나 겹치지 않는다`, bad.length === 0, bad.join(', '));
    await ctx.close();
  }
  ctx = await ctxOf(320, 640);
  a = await open(ctx);
  const wide = [];
  for (const tab of ['go', 'crew', 'train', 'save']) {
    await a.click(`[data-key=tab-${tab}]`);
    const over = await a.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) wide.push(`${tab} ${over}px`);
  }
  check('320px 폭에서 가로로 넘치지 않는다', wide.length === 0, wide.join(', '));
  await ctx.close();
  check('오류 없음', problems.length === 0, [...new Set(problems)].slice(0, 4).join(' / '));
} catch (err) {
  failed++;
  console.error(err, problems.slice(0, 4));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed}건 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
