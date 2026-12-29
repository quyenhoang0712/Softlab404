import { defineConfig, devices } from '@playwright/test'

// Smoke test of the built app: `npm run build && npm run e2e`. The API is mocked in the test, so no database is needed.
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4321',
    viewport: { width: 1440, height: 900 },
    // Chromium's fake camera feeds Vision Studio; the permission prompt is answered up front.
    permissions: ['camera'],
    launchOptions: {
      // WebGL without a GPU: SwiftShader draws the room in headless Chromium.
      args: [
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
      ],
    },
  },
  // The room is drawn by SwiftShader on the CPU, a few seconds a frame: run beside the other files it slowed them past
  // their timers, and they it past its own. The Terminal's files run together first; the room's file then runs alone
  // (one file, one worker). `--no-deps` runs the room alone, e.g. `npm run e2e -- e2e/smoke.spec.ts:112 --no-deps`.
  projects: [
    { name: 'terminal', testIgnore: /smoke\.spec\.ts/ },
    { name: 'room', testMatch: /smoke\.spec\.ts/, dependencies: ['terminal'] },
  ],
  // The built app, served with vercel.json's rewrites and headers, so the pages run under the production CSP.
  webServer: {
    command: 'node e2e/serve.mjs 4321',
    url: 'http://127.0.0.1:4321',
    reuseExistingServer: true,
    timeout: 30_000,
  },
})
