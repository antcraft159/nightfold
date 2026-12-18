// 2단계 흐름을 실제 브라우저에서 확인한다: node tests/browser/campaign.mjs [chrome|webkit]
// 전투는 tests/unit/bot.ts 의 조작기가 사람이 낼 수 있는 명령만으로 빠르게 진행한다.
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'vite';

const which = process.argv[2] ?? 'chrome';
const URL_ = 'http://localhost:5196/';
const server = await createServer({ server: { port: 5196, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = which === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '통과' : '실패'}  ${name}${detail === '' ? '' : `  (${detail})`}`);
};
const problems = [];
async function open(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('request', (r) => !/^(http:\/\/localhost:5196|data:|blob:)/.test(r.url()) && problems.push(`외부 요청 ${r.url()}`));
  await page.goto(URL_);
  await page.waitForSelector('#start');
  await page.waitForTimeout(200);
  return page;
}
const progress = (page) => page.evaluate(() => window.__nightfold.keeper.progress);
/** 디스크의 기록을 앱을 거치지 않고 읽거나 바꾼다. */
const stored = (page, write) =>
  page.evaluate(async (w) => {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('nightfold', 1);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const tx = db.transaction('slots', 'readwrite');
    const s = tx.objectStore('slots');
    if (w !== undefined) s.put(w, 'current');
    const out = await new Promise((ok) => (s.get('current').onsuccess = (e) => ok(e.target.result)));
    db.close();
    return out;
  }, write);
const settled = (page) => page.evaluate(() => window.__nightfold.keeper.queue);
const picked = (page, id, slot) => page.waitForFunction(([i, n]) => window.__nightfold.keeper.progress.party[n] === i, [id, slot], { timeout: 3000 });
const start = async (page, stage) => {
  if (stage) await page.click(`[data-key="stage-${stage}"]`);
  await page.click('#start');
  await page.waitForFunction(() => window.__nightfold.session?.state.tick > 3);
};
/** 한 화면에 steps 틱씩 진행한다. */
const play = async (page, steps) => {
  await page.evaluate(async (n) => {
    const { playBot } = await import('/tests/unit/bot.ts');
    const s = window.__nightfold.session;
    s.input.take = () => playBot(s.state);
    const step = s.advance.bind(s);
    s.advance = () => {
      const all = [];
      for (let i = 0; i < n && !s.over; i++) all.push(...step(1000 / 60));
      return n > 60 ? all.slice(-20) : all;
    };
  }, steps);
  await page.waitForSelector('.overlay:not([hidden]) .gains', { timeout: 90000 });
};
const text = (page, sel) => page.locator(sel).innerText();

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const page = await open(ctx);
  check('처음에는 1-1만 열려 있다', (await page.locator('.alley:not([disabled])').count()) === 1);

  await start(page);
  await play(page, 2000);
  const g1 = await text(page, '.gains');
  check('1-1 첫 승리 보상', g1.includes('우산등 합류') && g1.includes('훈련점 +3') && g1.includes('1-2'), g1.replaceAll('\n', ', '));
  await page.evaluate(() => window.__nightfold.settle(window.__nightfold.battle));
  await settled(page);
  check('같은 판을 다시 정산해도 보상은 한 번', (await progress(page)).points === 3 && (await stored(page)).points === 3);
  await page.reload();
  await page.waitForSelector('[data-key="stage-1-2"]:not([disabled])');
  const p1 = await progress(page);
  check('새로고침 뒤 기록 복원', p1.points === 3 && p1.unlocked.length === 4 && p1.cleared.join() === '1-1');

  await page.click('[data-key=slot-0]');
  check('고르기 창에는 얻은 대원만', (await page.locator('.pick').count()) === 4);
  await page.fill('.picker input', '우산');
  check('이름 검색', (await page.locator('.pick').count()) === 1);
  await page.click('.pick');
  await picked(page, 'NF-022-01', 0);
  await settled(page);
  check('편성을 바꾸면 저장된다', (await stored(page)).party[0] === 'NF-022-01');
  await page.click('[data-key=slot-1]');
  check('다시 열면 검색어가 비어 있다', (await page.locator('.pick').count()) === 4);
  await page.locator('.pick', { hasText: '우산등' }).click();
  await picked(page, 'NF-022-01', 1);
  const party = (await progress(page)).party;
  check('같은 대원을 고르면 자리를 맞바꾼다', party[1] === 'NF-022-01' && new Set(party).size === 3);

  await page.click('[data-key=tab-train]');
  await page.click('[data-key=train-방어]');
  await settled(page);
  const tr = await progress(page);
  check('훈련은 3점을 쓰고 점수가 없으면 잠긴다', tr.points === 0 && tr.training['방어'] === 1 && (await page.locator('[data-key^=train-]:not([disabled])').count()) === 0);
  await page.click('[data-key=tab-go]');

  await start(page, '1-2');
  check('고른 순서로 출전한다', await page.evaluate(() => {
    const h = window.__nightfold.session.state.data.heroes;
    return h[1].id === 'NF-022-01';
  }));
  await page.reload();
  await page.waitForSelector('#start');
  await page.waitForTimeout(200);
  check('전투 중 새로고침은 마지막으로 끝낸 전투까지 복원', (await progress(page)).cleared.join() === '1-1');

  // 나머지 여덟 골목. 화면을 그리면서 빠르게 돌려 연출 오류까지 살핀다.
  const names = [];
  const seen = new Set(['1-1']);
  for (const stage of ['1-2', '1-3', '1-3', '2-1', '2-2', '2-3', '2-3', '3-1', '3-2', '3-3', '3-3']) {
    const before = (await progress(page)).unlocked.length;
    await page.evaluate(() => {
      // 새로 얻은 대원을 번갈아 세워 모든 기술 연출을 거친다. 첫 자리는 먹솔로 둔다.
      const k = window.__nightfold.keeper;
      const u = k.progress.unlocked;
      return k.commit((p) => ({ ...p, party: ['NF-001-01', u.at(-1), u.at(-2)] }));
    });
    await start(page, stage);
    await play(page, 8);
    const gain = await text(page, '.gains');
    names.push(`${stage}: ${gain.replaceAll('\n', ', ')}`);
    await page.click('.overlay >> text=처음으로');
    // 첫 승리는 보상 한 명, 영입 도전은 보스와 재도전 합류 대원 하나, 새 대원 둘
    const want = seen.has(stage) ? 4 : 1;
    seen.add(stage);
    if ((await progress(page)).unlocked.length !== before + want) failed++, console.log('실패  대원 수가 맞지 않음', stage, gain);
  }
  await settled(page);
  const all = await stored(page);
  check('아홉 골목과 영입 도전 셋을 마치면 개별 15명과 합류 9명', all.cleared.length === 9 && all.unlocked.length === 24, `훈련점 ${all.points}`);
  for (const n of names) console.log('      ', n);

  // 내보내기와 가져오기
  await page.click('[data-key=tab-save]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=내보내기')]);
  const file = join(tmpdir(), `nightfold-test-${process.pid}.json`);
  await dl.saveAs(file);
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  check('내보낸 파일이 기록과 같다', saved.unlocked.length === 24 && saved.points === all.points);
  writeFileSync(file, JSON.stringify({ ...saved, points: -5 }));
  await page.setInputFiles('input[type=file]', file);
  await page.waitForSelector('dialog.ask');
  check('잘못된 파일은 거절하고 기록을 지킨다', (await text(page, 'dialog.ask')).includes('가져오지 못했습니다') && (await progress(page)).points === all.points);
  await page.click('dialog.ask button');
  writeFileSync(file, JSON.stringify({ ...saved, points: 42 }));
  await page.setInputFiles('input[type=file]', file);
  await page.click('dialog.ask >> text=그만두기');
  check('확인하지 않으면 바꾸지 않는다', (await progress(page)).points === all.points);
  await page.setInputFiles('input[type=file]', file);
  await page.click('dialog.ask button.primary');
  await page.waitForFunction(() => window.__nightfold.keeper.progress.points === 42);
  await settled(page);
  check('확인하면 가져온다', (await stored(page)).points === 42);

  // 다른 탭과 충돌
  const tab2 = await open(ctx);
  await page.click('[data-key=tab-train]');
  await page.click('[data-key=train-근접]');
  await settled(page);
  await tab2.click('[data-key=tab-train]');
  await tab2.click('[data-key=train-제어]');
  await tab2.waitForSelector('dialog.ask');
  check('다른 탭이 먼저 저장했으면 묻는다', (await text(tab2, 'dialog.ask h2')).includes('다른 탭'));
  await tab2.click('dialog.ask button.primary');
  await settled(tab2);
  const merged = await stored(tab2);
  check('두 탭의 훈련이 모두 남는다', merged.training['근접'] === 1 && merged.training['제어'] === 1 && merged.points === 36);
  await tab2.close();

  // 깨진 기록
  await stored(page, { broken: true });
  await page.reload();
  await page.waitForSelector('dialog.ask');
  check('깨진 기록은 이전 기록 복구를 제안한다', (await text(page, 'dialog.ask')).includes('이전 기록으로 복구'));
  await page.click('dialog.ask button.primary');
  await page.waitForFunction(() => window.__nightfold.keeper.progress.unlocked.length === 24);
  await settled(page);
  check('복구한 기록이 다시 저장된다', (await stored(page)).unlocked?.length === 24);
  await ctx.close();

  // 저장이 막힌 브라우저
  const noSave = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await noSave.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('막힘', 'SecurityError');
    };
  });
  const np = await open(noSave);
  check('저장이 막히면 임시 진행을 알린다', (await text(np, '.warn')).includes('임시 진행'));
  await start(np);
  await play(np, 2000);
  await np.click('.overlay >> text=다음 골목으로');
  check('임시 상태로도 이어 할 수 있다', (await np.locator('[data-key="stage-1-2"][aria-pressed=true]').count()) === 1 && (await np.locator('.warn').count()) === 1);
  await noSave.close();

  // 휴대폰 크기 (에뮬레이션)
  for (const [w, h] of [[360, 740], [390, 844], [568, 320], [844, 390], [820, 1180]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await open(c);
    const bad = [];
    for (const tab of ['go', 'crew', 'train', 'save']) {
      await p.tap(`[data-key=tab-${tab}]`);
      bad.push(...(await p.evaluate((t) => {
        const out = [...document.querySelectorAll('.home button')].map((b) => [b.innerText.split('\n')[0], b.getBoundingClientRect()]).filter(([, r]) => r.height < 47.9 || r.width < 47.9 || r.right > innerWidth + 1).map(([n, r]) => `${t} ${n} ${r.width.toFixed(0)}×${r.height.toFixed(0)}`);
        if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} 가로 넘침 ${document.documentElement.scrollWidth}`);
        return out;
      }, tab)));
    }
    await p.tap('[data-key=tab-go]');
    await p.screenshot({ path: new URL(`./output/${which}-home-${w}.png`, import.meta.url).pathname });
    await p.tap('[data-key=slot-0]');
    const box = await p.locator('dialog .sheet').boundingBox();
    if (box.x < 0 || box.y < 0 || box.x + box.width > w + 1 || box.y + box.height > h + 1) bad.push('고르기 창이 화면 밖');
    await p.screenshot({ path: new URL(`./output/${which}-picker-${w}.png`, import.meta.url).pathname });
    check(`${w}×${h} 처음 화면 버튼 48px, 넘침 없음`, bad.length === 0, bad.join(', '));
    await c.close();
  }
  check('콘솔 오류·경고와 외부 요청 없음', problems.length === 0, [...new Set(problems)].slice(0, 5).join(' / '));
} catch (err) {
  failed++;
  console.error(err, [...new Set(problems)].slice(0, 5));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed}건 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
