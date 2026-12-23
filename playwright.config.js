// Automated QA for Dino World (MIC-64). Runs the real game in a phone-sized Chromium.
// Local: npm test   ·   Against the live site: npm run test:live
const { defineConfig } = require('@playwright/test');
const BASE = process.env.BASE_URL || 'http://localhost:8765';
module.exports = defineConfig({
  testDir: 'tests',
  testIgnore: 'iphone.spec.js', // WebKit only, see playwright.iphone.config.js
  // CI's software GPU runs the game ~3x slower than a laptop; give each test room so timing never decides pass/fail.
  timeout: process.env.CI ? 360_000 : 150_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  // Tests are independent, so let sharding split them one by one. By file, shard 1 got the slow camera/drag/egg/home files and ran 28 min against 9-12 min for the others (MIC-160).
  fullyParallel: true,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  outputDir: 'test-results',
  use: {
    baseURL: BASE,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'python3 -m http.server 8765',
    url: 'http://localhost:8765/index.html',
    reuseExistingServer: !process.env.CI,
  },
});
