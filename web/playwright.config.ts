import { defineConfig, devices } from '@playwright/test'

// 에뮬레이터는 test:e2e 스크립트(firebase emulators:exec)가 띄운다. 여기서는 개발 서버만.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1, // 에뮬레이터 DB 하나를 같이 쓰므로 순서대로
  use: { baseURL: 'http://127.0.0.1:5180', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 5180 --strictPort',
    url: 'http://127.0.0.1:5180',
    env: { VITE_USE_EMULATOR: '1' },
    reuseExistingServer: false,
  },
  projects: [
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 420, height: 900 } } },
    { name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
  ],
})
