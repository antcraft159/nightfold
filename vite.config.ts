import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 기획 원본은 개발 서버로도 내보내지 않는다. publicDir 도 쓰지 않는다.
  publicDir: false,
  // GitHub Pages 의 /nightfold/ 같은 하위 주소에서도 열리도록 상대 경로를 쓴다.
  base: './',
  server: { fs: { deny: ['**/docs/**', '**/data/candidates.json', '**/.git/**', '.env*'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, license: { fileName: 'licenses.md' } },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
