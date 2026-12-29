import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app";

describe("siteKey", () => {
  const app = createApp({ log: () => {}, siteKey: "k" });
  const ask = (path: string, key?: string) => app(new Request(`https://hvaskerder-production.up.railway.app${path}`, { headers: key ? { "x-hoaj-key": key } : {} }));

  test("refuses a request without the key, as one to the Railway address", async () => {
    expect((await ask("/api/days/2026-12-29")).status).toBe(403);
    expect((await ask("/", "wrong")).status).toBe(403);
  });

  test("answers one with it, as from Cloudflare", async () => {
    expect((await ask("/nothing-here", "k")).status).toBe(404);
  });

  test("leaves /healthz open for Railway", async () => {
    expect((await ask("/healthz")).status).toBe(200);
  });

  test("checks nothing without one", async () => {
    const open = createApp({ log: () => {} });
    expect((await open(new Request("https://x/nothing-here"))).status).toBe(404);
  });
});
