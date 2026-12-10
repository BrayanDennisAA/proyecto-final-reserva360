"use strict";
/**
 * Proxy HTTP transparente con contador de peticiones. Se coloca ENTRE Booking
 * API y la Inventory API real para observar (sin mockear) qué llamadas hace
 * Booking. Útil para afirmar "Booking no invoca a Inventory si los datos son inválidos".
 */
const http = require("node:http");

function startCountingProxy(targetUrl, { port = 0 } = {}) {
  const target = new URL(targetUrl);
  const calls = [];
  const server = http.createServer((req, res) => {
    calls.push({ method: req.method, path: req.url });
    const upstream = http.request(
      { host: target.hostname, port: target.port, path: req.url, method: req.method, headers: req.headers },
      (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); }
    );
    upstream.on("error", () => { res.statusCode = 502; res.end(); });
    req.pipe(upstream);
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        calls,
        reset: () => { calls.length = 0; },
        stop: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }),
      });
    });
  });
}

module.exports = { startCountingProxy };
