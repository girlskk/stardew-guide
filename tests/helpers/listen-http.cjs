// Test-only HTTP listener: bind a declared high port, never an ephemeral unsafe port.
"use strict";
const assert = require("node:assert/strict");
async function listenHttp(
  server,
  { startPort = 20000, maxAttempts = 32 } = {},
) {
  assert(
    Number.isInteger(startPort) && startPort >= 20000 && startPort < 30000,
    "HTTP validation starts within the high safe range",
  );
  assert(
    Number.isInteger(maxAttempts) &&
      maxAttempts > 0 &&
      maxAttempts <= 128 &&
      startPort + maxAttempts <= 30000,
    "HTTP validation retries are bounded",
  );
  for (let offset = 0; offset < maxAttempts; offset++) {
    const port = startPort + offset;
    const bound = await new Promise((resolve, reject) => {
      const cleanup = () => {
        server.removeListener("error", onError);
        server.removeListener("listening", onListening);
      };
      const onError = (error) => {
        cleanup();
        if (error.code === "EADDRINUSE") {
          resolve(false);
        } else {
          reject(error);
        }
      };
      const onListening = () => {
        cleanup();
        resolve(true);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      try {
        server.listen({ port, host: "127.0.0.1", exclusive: true });
      } catch (error) {
        onError(error);
      }
    });
    if (bound) {
      return port;
    }
  }
  throw new Error(
    `No HTTP validation port available after ${maxAttempts} bounded attempts from ${startPort}`,
  );
}
module.exports = { listenHttp };
