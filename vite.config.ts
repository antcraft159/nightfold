import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const SITE = 'https://antcraft159.github.io/nightfold-play/';

/** Phaser 파일 안에 묶여 있어 자동 목록에 나오지 않는 코드의 고지문을 덧붙인다. */
const notices = {
  name: 'nightfold-notices',
  apply: 'build' as const,
  writeBundle(opt: { dir?: string }) {
    appendFileSync(`${opt.dir}/licenses.md`, `\n${readFileSync(new URL('./NOTICES.md', import.meta.url), 'utf8')}`);
    // 검색엔진에 알릴 주소 목록. 공개 주소가 바뀌면 index.html 의 canonical 과 함께 고친다.
    writeFileSync(`${opt.dir}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url></urlset>\n`);
  },
};

export default defineConfig({
  // 기획 원본은 개발 서버로도 내보내지 않는다. publicDir 도 쓰지 않는다.
  plugins: [notices],
  publicDir: false,
  // GitHub Pages 의 /nightfold/ 같은 하위 주소에서도 열리도록 상대 경로를 쓴다.
  base: './',
  server: { fs: { deny: ['**/docs/**', '**/data/candidates.json', '**/.git/**', '.env*'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, license: { fileName: 'licenses.md' } },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
