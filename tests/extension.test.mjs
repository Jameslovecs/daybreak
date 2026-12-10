import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
const code = readFileSync(
  new URL("../extension/background.js", import.meta.url),
  "utf8",
);
function sandbox({ state = {}, execute, fetcher } = {}) {
  const calls = { alarms: [], closed: [], sent: [] };
  const memory = { ...state };
  const ctx = vm.createContext({
    URL,
    Date,
    Map,
    Promise,
    Error,
    AbortSignal,
    setTimeout: (f) => {
      f();
      return 1;
    },
    fetch:
      fetcher ||
      (async (url, opts) => {
        calls.sent.push({ url, opts });
        return { ok: true, json: async () => ({ accepted: 1 }) };
      }),
    chrome: {
      runtime: {
        id: "test",
        onInstalled: { addListener() {} },
        onStartup: { addListener() {} },
        onMessage: { addListener() {} },
      },
      alarms: {
        clear: async () => {},
        create: async (...args) => calls.alarms.push(args),
        onAlarm: { addListener() {} },
      },
      storage: {
        local: {
          get: async () => ({ ...memory }),
          set: async (d) => Object.assign(memory, d),
        },
      },
      tabs: {
        create: async () => ({ id: 7 }),
        get: async () => ({ status: "complete" }),
        remove: async (id) => calls.closed.push(id),
      },
      scripting: {
        executeScript: execute || (async () => [{ result: false }]),
      },
    },
  });
  vm.runInContext(code, ctx);
  return { ctx, calls, memory, run: (s) => vm.runInContext(s, ctx) };
}
test("companion schedules only when explicitly enabled", async () => {
  const a = sandbox();
  await a.run("schedule()");
  assert.equal(a.calls.alarms.length, 0);
  const b = sandbox({ state: { enabled: true, time: "08:00" } });
  await b.run("schedule()");
  assert.equal(b.calls.alarms.length, 1);
  assert.ok(b.calls.alarms[0][1].when > Date.now());
});
test("companion refuses X when Following tab cannot be verified and closes its tab", async () => {
  const s = sandbox();
  await assert.rejects(s.run("readX()"), /Following tab not found/);
  assert.deepEqual(s.calls.closed, [7]);
  let step = 0;
  const wrongTab = sandbox({
    execute: async () => [{ result: ++step === 1 }],
  });
  await assert.rejects(wrongTab.run("readX()"), /did not switch to Following/);
  assert.deepEqual(wrongTab.calls.closed, [7]);
  assert.equal(wrongTab.calls.sent.length, 0);
});
test("companion refuses non-Luma calendar URLs", async () => {
  const s = sandbox();
  await assert.rejects(
    s.run('readLuma("https://evil.example/calendar")'),
    /luma.com/,
  );
  assert.equal(s.calls.closed.length, 0);
});
test("companion sends ingest key in header, never URL or payload", async () => {
  const s = sandbox();
  await s.run(
    'send({site:"https://daybreak.example",token:"test-secret"},"Grok",[{title:"A"}])',
  );
  assert.equal(s.calls.sent[0].url, "https://daybreak.example/api/ingest");
  assert.equal(
    s.calls.sent[0].opts.headers.Authorization,
    "Bearer test-secret",
  );
  assert.ok(!s.calls.sent[0].opts.body.includes("test-secret"));
});
test("companion rejects insecure destination and embedded credentials", async () => {
  const s = sandbox();
  await assert.rejects(
    s.run('send({site:"http://example.com",token:"x"},"Grok",[])'),
    /HTTPS/,
  );
  await assert.rejects(
    s.run('send({site:"https://user:pass@example.com",token:"x"},"Grok",[])'),
    /HTTPS/,
  );
  assert.equal(s.calls.sent.length, 0);
});
test("partial source failure is reported and running state always clears", async () => {
  const s = sandbox({ state: { token: "test", xEnabled: true, lumaUrl: "" } });
  const r = await s.run("sync()");
  assert.match(r.error, /Following/);
  assert.equal(s.memory.running, false);
  assert.equal(s.memory.lastResults.length, 1);
});
