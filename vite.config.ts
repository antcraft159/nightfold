import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 기획 원본은 개발 서버로도 내보내지 않는다. publicDir 도 쓰지 않는다.
  publicDir: false,
  server: { fs: { deny: ['**/docs/**', '**/data/candidates.json', '**/.git/**', '.env*'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
