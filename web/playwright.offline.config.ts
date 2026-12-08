import { defineConfig, devices } from '@playwright/test'

// 오프라인 서비스 워커 시험 — 개발 서버가 아니라 빌드 결과물을 운영 헤더로 띄워서 본다 (npm run test:offline).
// 에뮬레이터(auth · firestore)는 test:offline 스크립트가 띄운다
export default defineConfig({
  testDir: './e2e-offline',
  globalSetup: './e2e-offline/build.ts',
  outputDir: './test-results/offline',
  timeout: 120_000,
  workers: 1, // 서버 하나를 내렸다 올렸다 하므로 순서대로
  use: { baseURL: 'http://127.0.0.1:5190', ...devices['Desktop Chrome'], viewport: { width: 420, height: 900 },
    channel: 'chromium', // 가벼운 headless shell 은 알림(showNotification)이 안 돼서 진짜 크로미움으로
    trace: 'retain-on-failure' },
})
