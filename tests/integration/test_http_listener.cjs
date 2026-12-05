// Pure listener contracts with event fixtures; no sockets, browser or sampling.
"use strict";
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { listenHttp } = require("../helpers/listen-http.cjs");
class Server extends EventEmitter {
  constructor(results) {
    super();
    this.results = results;
    this.calls = [];
  }
  listen(options) {
    this.calls.push(options);
    const result = this.results.shift();
    queueMicrotask(() => {
      if (result) {
        this.emit("error", Object.assign(new Error(result), { code: result }));
      } else {
        this.emit("listening");
      }
    });
  }
}
async function main() {
  const server = new Server(["EADDRINUSE", null]);
  assert.equal(await listenHttp(server), 20001);
  assert.deepEqual(
    server.calls.map((call) => call.port),
    [20000, 20001],
  );
  assert(
    server.calls.every((call) => call.host === "127.0.0.1" && call.exclusive),
  );
  assert.equal(server.listenerCount("error"), 0);
  assert.equal(server.listenerCount("listening"), 0);
  const blocked = new Server(["EADDRINUSE", "EADDRINUSE"]);
  await assert.rejects(
    listenHttp(blocked, { maxAttempts: 2 }),
    /bounded attempts/,
  );
  assert.equal(blocked.calls.length, 2);
  assert.equal(blocked.listenerCount("listening"), 0);
  const permissions = new Server(["EACCES"]);
  await assert.rejects(
    listenHttp(permissions),
    (error) => error.code === "EACCES",
  );
  assert.equal(permissions.calls.length, 1);
  for (const options of [
    { startPort: 6669 },
    { maxAttempts: 0 },
    { maxAttempts: 129 },
    { startPort: 29999, maxAttempts: 2 },
  ]) {
    await assert.rejects(listenHttp(new Server([]), options));
  }
  console.log(
    "PASS: explicit safe high ports, bounded address-in-use retry, other " +
      "failures preserved, no stale listeners or unsafe fallback",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
