import { appendFileSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

/** Phaser 파일 안에 묶여 있어 자동 목록에 나오지 않는 코드의 고지문을 덧붙인다. */
const notices = {
  name: 'nightfold-notices',
  apply: 'build' as const,
  writeBundle(opt: { dir?: string }) {
    appendFileSync(`${opt.dir}/licenses.md`, `\n${readFileSync(new URL('./NOTICES.md', import.meta.url), 'utf8')}`);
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
