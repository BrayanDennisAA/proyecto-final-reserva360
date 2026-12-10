// @ts-check
"use strict";
const { defineConfig, devices } = require("@playwright/test");

/**
 * Cada prueba levanta su PROPIA pila (Inventory + Booking + Gateway) en puertos libres
 * mediante el fixture `stack` (tests/ui/fixtures.js): aislamiento total, sin datos compartidos,
 * ejecución paralela segura y sin dependencia de `npm start` ni de los puertos 3000-4002.
 */
module.exports = defineConfig({
  testDir: "./tests/ui",
  outputDir: "artifacts/ui/test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // sin reintentos: un fallo intermitente debe investigarse, no ocultarse
  workers: process.env.CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "artifacts/ui/playwright-report", open: "never" }],
    ["junit", { outputFile: "artifacts/reports/junit-ui.xml" }],
  ],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "es-ES",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
