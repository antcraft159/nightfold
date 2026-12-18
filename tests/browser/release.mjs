// 공개할 빌드 그대로를 하위 주소에서 확인한다: npm run build 뒤 node tests/browser/release.mjs [chrome|webkit] [주소]
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium, webkit } from 'playwright-core';

const which = process.argv[2] ?? 'chrome';
const dist = new URL('../../dist/', import.meta.url).pathname;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/markdown' };
const server = createServer((req, res) => {
  const path = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname.replace('/nightfold-play/', '/')).replace(/\/$/, '/index.html'));
  if (!path.startsWith(dist) || !existsSync(path) || !statSync(path).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': `${TYPE[extname(path)]}; charset=utf-8` });
  createReadStream(path).pipe(res);
});
await new Promise((ok) => server.listen(5193, ok));
const url = process.argv[3] ?? 'http://localhost:5193/nightfold-play/';
const origin = new URL(url).origin;
const browser = which === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '통과' : '실패'}  ${name}${detail ? `  (${detail})` : ''}`);
};
try {
  if (!process.argv[3]) {
    const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name);
    check('배포 폴더에 게임 파일만 있다', files.every((f) => /^(index\.html|licenses\.md|sitemap\.xml|.+\.(js|css))$/.test(f)), files.join(', '));
  }
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const problems = [];
  let blocked = false;
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !blocked && problems.push(m.text()));
  page.on('request', (r) => !r.url().startsWith(origin) && !/^(data|blob):/.test(r.url()) && problems.push(`외부 요청 ${r.url()}`));
  await page.goto(url);
  await page.waitForSelector('#start');
  check('시험용 통로가 빠져 있다', await page.evaluate(() => !('__nightfold' in window)));
  check('검색엔진이 읽을 설명이 있고 색인을 막지 않는다', await page.evaluate(() => !document.querySelector('meta[name=robots]') && (document.querySelector('meta[name=description]')?.content.length ?? 0) > 40 && !!document.querySelector('link[rel=canonical]')));

  // 전투 파일을 못 받으면 알리고, 연결이 돌아오면 이어진다.
  blocked = true;
  await page.route('**/Battle*', (r) => r.abort());
  await page.tap('#start');
  await page.waitForSelector('text=전장을 불러오지 못했습니다');
  await page.unroute('**/Battle*');
  await page.getByRole('button', { name: '다시 시도' }).tap();
  await page.waitForSelector('.field canvas');
  blocked = false;
  check('전투 파일을 못 받아도 다시 시도로 시작한다', true);

  const clock = () => page.locator('.top').innerText();
  const a = await clock();
  await page.waitForTimeout(2500);
  check('전투 시간이 흐른다', a !== (await clock()));
  await page.tap('[data-act=shield]');
  await page.waitForTimeout(300);
  await page.tap('[data-act=skill]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: new URL(`./output/release-${which}.png`, import.meta.url).pathname });
  await page.tap('.chips button:last-child');
  await page.tap('text=처음으로');
  await page.waitForSelector('#start');
  check('처음으로 돌아온다', (await page.locator('.field canvas').count()) === 0);
  check('오류와 외부 요청 없음', problems.length === 0, problems.slice(0, 3).join(' / '));
} catch (err) {
  failed++;
  console.error(err);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `\n${failed}건 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
