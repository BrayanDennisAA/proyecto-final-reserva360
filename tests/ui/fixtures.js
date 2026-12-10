"use strict";
const base = require("@playwright/test");
const { startFullStack } = require("../helpers/stack");
const { ReservaPage } = require("./pages/ReservaPage");

/**
 * Fixtures:
 *  - stack:   pila aislada (servicios reales) por prueba, estado inicial R101/R102 disponibles, R103 no.
 *  - baseURL: apunta al Gateway de esa pila.
 *  - reserva: Page Object de la pantalla única de Reserva360.
 */
const test = base.test.extend({
  stack: async ({}, use) => {
    const stack = await startFullStack();
    await use(stack);
    await stack.stop();
  },
  baseURL: async ({ stack }, use) => use(stack.baseURL),
  reserva: async ({ page }, use) => use(new ReservaPage(page)),
});

module.exports = { test, expect: base.expect };
