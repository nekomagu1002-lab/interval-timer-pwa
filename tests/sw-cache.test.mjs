import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const prefix = "my-training-pwa-";
const current = "my-training-pwa-v1.0.0-r8";

test("activation deletes only this app's obsolete caches", async () => {
  const listeners = {};
  const keys = [current, `${prefix}obsolete`, "unrelated-cache", "my-training-pwa-v1.0.0-r6", "fe-a-pwa-v9", "fe-b-tracer-v2"];
  const deleted = [];
  vm.runInNewContext(source, {
    self: { addEventListener: (name, fn) => { listeners[name] = fn; }, clients: { claim: async () => {} } },
    caches: { keys: async () => [...new Set(keys)], delete: async (key) => { deleted.push(key); return true; } },
  });
  let done;
  listeners.activate({ waitUntil: (promise) => { done = promise; } });
  await done;
  assert.deepEqual(deleted, [`${prefix}obsolete`, "my-training-pwa-v1.0.0-r6"]);
  assert.ok(!deleted.includes(current));
});

test("activation preserves all caches when this app has no obsolete versions", async () => {
  const listeners = {};
  const deleted = [];
  vm.runInNewContext(source, {
    self: { addEventListener: (name, fn) => { listeners[name] = fn; }, clients: { claim: async () => {} } },
    caches: { keys: async () => [current, "another-application-v1"], delete: async (key) => { deleted.push(key); } },
  });
  let done;
  listeners.activate({ waitUntil: (promise) => { done = promise; } });
  await done;
  assert.deepEqual(deleted, []);
});
