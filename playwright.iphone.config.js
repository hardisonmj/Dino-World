// Safari's engine (WebKit) at iPhone size. Run: npx playwright test -c playwright.iphone.config.js
const { defineConfig, devices } = require('@playwright/test');
const base = require('./playwright.config');
module.exports = defineConfig({
  ...base,
  testIgnore: [],
  testMatch: ['iphone.spec.js', 'smoke.spec.js'],
  use: {
    ...devices['iPhone 14'],
    baseURL: base.use.baseURL,
    screenshot: 'only-on-failure',
  },
});
