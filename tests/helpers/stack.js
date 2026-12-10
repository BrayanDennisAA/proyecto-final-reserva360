"use strict";
/**
 * Helper compartido por las suites de integración, contrato, UI y resiliencia.
 * Levanta los servicios REALES de Reserva360 (src/*.js) como procesos hijos en
 * puertos libres y con estado en memoria limpio. NO modifica la aplicación.
 */
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "..", "src");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(url, { timeoutMs = 10000, intervalMs = 50 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastError = e;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Servicio no listo en ${url}: ${lastError && lastError.message}`);
}

function startProcess(file, env) {
  const child = spawn(process.execPath, [path.join(SRC, file)], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
  child.exited = new Promise((resolve) => child.once("exit", resolve));
  return child;
}

async function stopProcess(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  await child.exited;
}

/** Inventory API aislada (estado inicial R101/R102 disponibles, R103 no). */
async function startInventory() {
  const port = await getFreePort();
  const proc = startProcess("inventory.js", { INVENTORY_PORT: String(port) });
  const url = `http://127.0.0.1:${port}`;
  await waitForHealth(`${url}/health`);
  return { url, port, proc, stop: () => stopProcess(proc) };
}

/** Booking API apuntando a `inventoryUrl` (real, proxy, stub o inexistente). */
async function startBooking(inventoryUrl) {
  const port = await getFreePort();
  const proc = startProcess("booking.js", { BOOKING_PORT: String(port), INVENTORY_URL: inventoryUrl });
  const url = `http://127.0.0.1:${port}`;
  await waitForHealth(`${url}/health`);
  return { url, port, proc, stop: () => stopProcess(proc) };
}

/** Gateway + frontend apuntando a Inventory y Booking. */
async function startGateway(inventoryUrl, bookingUrl) {
  const port = await getFreePort();
  const proc = startProcess("gateway.js", {
    PORT: String(port),
    INVENTORY_URL: inventoryUrl,
    BOOKING_URL: bookingUrl,
  });
  const url = `http://127.0.0.1:${port}`;
  await waitForHealth(`${url}/api/health`);
  return { url, port, proc, stop: () => stopProcess(proc) };
}

/** Pila completa aislada: Inventory + Booking + Gateway. */
async function startFullStack() {
  const inventory = await startInventory();
  const booking = await startBooking(inventory.url);
  const gateway = await startGateway(inventory.url, booking.url);
  return {
    inventory,
    booking,
    gateway,
    baseURL: gateway.url,
    stop: async () => {
      await Promise.all([gateway.stop(), booking.stop(), inventory.stop()]);
    },
  };
}

/** Helper HTTP JSON que no lanza en status != 2xx. */
async function http(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { status: res.status, headers: res.headers, text, json };
}

module.exports = {
  getFreePort, waitForHealth, startInventory, startBooking, startGateway,
  startFullStack, stopProcess, startProcess, http,
};
