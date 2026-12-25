import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
const require = createRequire(import.meta.url);
function load(store) {
  const mod = { exports: {} };
  const source = ts.transpileModule(readFileSync("src/lib/rate-limit.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("require", "module", "exports", source)((id) => id === "server-only" ? {} : id === "@/lib/firebase-admin" ? { firestore: () => store } : require(id), mod, mod.exports);
  return mod.exports;
}
test("shared limiter is atomic across instances, expires, hashes keys, and fails closed", async () => {
  const original = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const data = new Map();
  let queue = Promise.resolve();
  const store = {
    collection: (name) => { assert.equal(name, "_rateLimits"); return { doc: (id) => { assert.match(id, /^[a-f0-9]{64}$/); return { id }; } }; },
    runTransaction: (callback) => {
      const result = queue.then(() => callback({ getAll: async (...refs) => refs.map((r) => ({ exists: data.has(r.id), data: () => data.get(r.id) })), set: (r, value) => data.set(r.id, value) }));
      queue = result.catch(() => {}); return result;
    },
  };
  try {
    const a = load(store), b = load(store);
    const rule = [{ key: "test-ip", limit: 2, seconds: 60 }];
    const outcomes = await Promise.all([a.consumeRateLimits(rule), b.consumeRateLimits(rule), a.consumeRateLimits(rule)]);
    assert.equal(outcomes.filter((r) => r.allowed).length, 2);
    assert.ok(outcomes[2].retryAfter > 0);
    for (const bucket of data.values()) bucket.until = Date.now() - 1;
    assert.equal((await b.consumeRateLimits(rule)).allowed, true);
    await assert.rejects(load({ collection() { throw new Error("Unavailable"); } }).consumeRateLimits(rule), /Unavailable/);
  } finally { if (original === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = original; }
});
test("identity ignores spoofed forwarded headers on Vercel", () => {
  const original = process.env.VERCEL;
  try {
    process.env.VERCEL = "1";
    const limiter = load({});
    assert.equal(limiter.requestIdentity(new Headers({ "x-forwarded-for": "1.2.3.4", "x-vercel-forwarded-for": "203.0.113.5" })), "203.0.113.5");
    assert.equal(limiter.requestIdentity(new Headers({ "x-forwarded-for": "1.2.3.4" })), "unknown");
  } finally { if (original === undefined) delete process.env.VERCEL; else process.env.VERCEL = original; }
});
