import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cities, originOf } from "../cities";
import { createApp } from "../src/app";
import { createLogger } from "../src/log";
import { createPages } from "../src/seo";
import { startServer } from "../src/server";

const logs: string[] = [];
let server: ReturnType<typeof startServer>;
let base: string;

beforeAll(() => {
  server = startServer({ port: 0, log: createLogger((l) => logs.push(l)) });
  base = `http://localhost:${server.port}`;
});
afterAll(() => server.stop(true));

describe("healthz", () => {
  test("answers 200 ok and is not logged", async () => {
    const before = logs.length;
    const r = await fetch(`${base}/healthz`);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("ok");
    expect((await fetch(`${base}/healthz`, { method: "POST" })).status).toBe(405);
    expect(logs.length).toBe(before);
  });
});

describe("anything else", () => {
  test("a bare 404", async () => {
    for (const path of ["/", "/mcp", "/mcp/x", "/api/keys", "/api/chat", "/icon.gif", "/icon.png/x", "/public/icon.svg", "/constructor", "/favicon.ico/"]) {
      for (const method of ["GET", "POST"]) {
        const r = await fetch(`${base}${path}`, { method });
        expect(r.status).toBe(404);
        expect(await r.text()).toBe("");
      }
    }
  });

  test("is logged without the client's address, and an old /mcp/<secret> address without its secret", async () => {
    await fetch(`${base}/mcp/TOPSECRET`, { headers: { "x-forwarded-for": "9.9.9.9, 1.2.3.4" } });
    const line = logs.at(-1)!;
    expect(line).not.toContain("TOPSECRET");
    expect(JSON.parse(line)).toMatchObject({ evt: "request", method: "GET", path: "/mcp/<redacted>", status: 404 });
    expect(JSON.parse(line)).not.toHaveProperty("ip");
    // neither the proxy's header nor the socket's
    expect(line).not.toMatch(/9\.9\.9\.9|1\.2\.3\.4|127\.0\.0\.1|::1/);
  });
});

describe("icons", () => {
  const sig = async (r: Response) => Array.from(new Uint8Array(await r.arrayBuffer()).slice(0, 4));
  const cases: [string, string, number[] | string][] = [
    ["/icon.png", "image/png", [0x89, 0x50, 0x4e, 0x47]],
    ["/icon-192.png", "image/png", [0x89, 0x50, 0x4e, 0x47]],
    ["/favicon.ico", "image/x-icon", [0, 0, 1, 0]],
    ["/icon.svg", "image/svg+xml", "<svg"],
    ["/og.png", "image/png", [0x89, 0x50, 0x4e, 0x47]],
  ];

  test("serve the right bytes, type and cache header", async () => {
    for (const [path, type, magic] of cases) {
      const r = await fetch(`${base}${path}`);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe(type);
      expect(r.headers.get("cache-control")).toBe("public, max-age=86400");
      if (typeof magic === "string") expect(await r.text()).toContain(magic);
      else expect(await sig(r)).toEqual(magic);
    }
  });

  test("the 512 png is 512x512, the picture of a shared link 1200x630, and the ico holds a png", async () => {
    const png = new DataView(await (await fetch(`${base}/icon.png`)).arrayBuffer());
    expect([png.getUint32(16), png.getUint32(20)]).toEqual([512, 512]);
    const og = new DataView(await (await fetch(`${base}/og.png`)).arrayBuffer());
    expect([og.getUint32(16), og.getUint32(20)]).toEqual([1200, 630]);
    const ico = new Uint8Array(await (await fetch(`${base}/favicon.ico`)).arrayBuffer());
    expect(Array.from(ico.slice(22, 26))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  test("HEAD answers headers only; other methods get 405", async () => {
    const h = await fetch(`${base}/icon.png`, { method: "HEAD" });
    expect(h.status).toBe(200);
    expect(h.headers.get("content-type")).toBe("image/png");
    expect(Number(h.headers.get("content-length"))).toBeGreaterThan(0);
    expect((await h.arrayBuffer()).byteLength).toBe(0);
    const p = await fetch(`${base}/icon.png`, { method: "POST" });
    expect(p.status).toBe(405);
  });
});

describe("the archive", () => {
  const ask = async (path: string, init: RequestInit = {}, archive = true) => {
    const s = startServer({ port: 0, log: () => {}, ...(archive && { cities: { kbh: { archive: { token: "planted-token", day: (day: string) => [{ day }] } } } }) });
    try {
      return await fetch(`http://localhost:${s.port}${path}`, init);
    } finally {
      s.stop(true);
    }
  };
  const auth = { headers: { authorization: "Bearer planted-token" } };
  test("a past day to the judge's token, never cached", async () => {
    const r = await ask("/api/archive/2026-12-08", auth);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual([{ day: "2026-12-08" }]);
  });
  test("401 without the token or with another; 404 for what is not a date, and when the server has no token", async () => {
    expect((await ask("/api/archive/2026-12-08")).status).toBe(401);
    expect((await ask("/api/archive/2026-12-08", { headers: { authorization: "Bearer planted-tokem" } })).status).toBe(401);
    expect((await ask("/api/archive/x", auth)).status).toBe(404);
    expect((await ask("/api/archive/2026-12-08", auth, false)).status).toBe(404);
    expect((await ask("/api/archive/2026-12-08", { ...auth, method: "POST" })).status).toBe(405);
  });
});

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

describe("the privacy page", () => {
  const app = createApp({ log: () => {}, cities: Object.fromEntries(Object.values(cities).map((c) => [c.id, { pages: createPages(c, undefined) }])) });
  const ask = (url: string, method = "GET") => app(new Request(url, { method }));

  test("is at /privatliv on every city's address, in Danish and in English, without any events", async () => {
    for (const city of Object.values(cities)) {
      const origin = originOf(city);
      for (const [query, lang, heading] of [["", "da", "Privatliv"], ["?lang=en", "en", "Privacy"]]) {
        const r = await ask(`${origin}/privatliv${query}`);
        expect([r.status, r.headers.get("content-type")]).toEqual([200, "text/html; charset=utf-8"]);
        const html = await r.text();
        expect(html).toContain(`<html lang="${lang}">`);
        expect(html).toContain(`<h1>${heading}</h1>`);
        expect(html).toContain(`<link rel="canonical" href="${origin}/privatliv${query}">`);
        expect(html).toContain('href="mailto:kontakt@hvaskerder.dk"');
        for (const said of ["Cloudflare Web Analytics", "Turnstile", "Gemt"]) expect(html).toContain(said);
      }
    }
    expect((await ask(`${originOf(cities.kbh)}/privatliv`, "POST")).status).toBe(405);
  });
});

describe("the about page", () => {
  const app = createApp({ log: () => {}, cities: Object.fromEntries(Object.values(cities).map((c) => [c.id, { pages: createPages(c, undefined) }])) });
  const ask = (url: string) => app(new Request(url));

  test("is at /om on every city's address, in Danish and in English, with what the map shows and leaves out", async () => {
    for (const city of Object.values(cities)) {
      const origin = originOf(city);
      for (const [query, lang, heading, said] of [["", "da", "Om hvaskerder", ["Det viser vi", "Det viser vi ikke", "uden at være medlem", "Forløb over flere gange"]], ["?lang=en", "en", "About hvaskerder", ["What we show", "What we leave out", "without a membership", "Courses of several meetings"]]] as const) {
        const r = await ask(`${origin}/om${query}`);
        expect([r.status, r.headers.get("content-type")]).toEqual([200, "text/html; charset=utf-8"]);
        const html = await r.text();
        expect(html).toContain(`<html lang="${lang}">`);
        expect(html).toContain(`<h1>${heading}</h1>`);
        expect(html).toContain(`<link rel="canonical" href="${origin}/om${query}">`);
        expect(html).toContain(city.words[lang].around);
        for (const s of said) expect(html).toContain(s);
      }
    }
  });
});
