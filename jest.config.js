"use strict";
/** Jest ejecuta sólo integración, contrato y resiliencia (UI usa Playwright). */
const project = (name, dir) => ({
  displayName: name,
  testEnvironment: "node",
  testMatch: [`<rootDir>/tests/${dir}/**/*.test.js`],
});
module.exports = {
  testTimeout: 30000,
  projects: [project("integration", "integration"), project("contract", "contract"), project("resilience", "resilience")],
  reporters: [
    "default",
    ["jest-junit", {
      outputDirectory: process.env.REPORT_DIR || "artifacts/reports",
      outputName: `junit-${process.env.REPORT_NAME || "jest"}.xml`,
      classNameTemplate: "{classname}", titleTemplate: "{title}",
    }],
  ],
};
