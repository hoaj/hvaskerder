/** The events of Aarhus Kommune's swimming halls and ice rinks, from their pages on vigirbyenpuls.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { placed } from "../../src/places";
import { areaOf } from "../../src/places/areas";
import { timing } from "../../../skills/vigirbyenpuls/cli/src/lib/events";

timing.pauseMs = 0;
const DATE = "2031-01-07"; // a Tuesday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-vigirbyenpuls-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "1", title: "Tirsdagsgus", date: DATE, time: "18:00", endTime: "19:30", venue: "Badeanstalten Spanien", address: "Spanien 1, 8000 Aarhus C", area: "aarhus", priceDKK: 95, free: false, priceText: "95 kr. pr. person",
  ageFrom: 15, soldOut: null, cancelled: false, url: "https://vigirbyenpuls.dk/a", ticketUrl: "https://computicket.dk/x", description: "Planted gus.", ...over,
});

describe("vigirbyenpuls", () => {
  test("is a source of Aarhus alone, before the calendars", () => {
    expect(sourcesOf(AARHUS).indexOf("vigirbyenpuls")).toBeLessThan(sourcesOf(AARHUS).indexOf("kultunaut"));
    expect(sourcesOf(KBH)).not.toContain("vigirbyenpuls");
  });

  test("a gus with its age and price, linked to the hall's page; the rink is outdoors; only the asked day", () => {
    const rows = [
      row(),
      row({ id: "2", title: "Yoga og velvære", description: "Yoga med gus." }),
      row({ id: "3", title: "Isdisco", venue: "Skøjtebanen i Thorkild Simonsens Park", address: null, description: "Musik på isen." }),
      row({ id: "4", title: "Pool Party for 4.-6. klasse", venue: "Lyseng Svømmebad", description: "En fest." }),
      row({ id: "6", title: "Fredags-isdisco: familiedisco", venue: "Aarhus Skøjtehal", description: "Musik på isen." }),
      row({ id: "5", date: "2031-01-14" }),
    ];
    expect(itemsOf("vigirbyenpuls", { events: rows }, DATE)).toEqual([
      expect.objectContaining({
        id: "vigirbyenpuls:1", kind: "event", title: "Tirsdagsgus", date: DATE, time: "18:00", endTime: "19:30", venue: "Badeanstalten Spanien", address: "Spanien 1, 8000 Aarhus C", area: "aarhus",
        priceText: "95 kr. pr. person", priceMin: 95, priceMax: 95, free: false, ageFrom: 15, audience: [], categories: ["Saunagus"], indoor: true, url: "https://vigirbyenpuls.dk/a",
      }),
      expect.objectContaining({ id: "vigirbyenpuls:2", categories: ["Yoga", "Saunagus"], indoor: true }),
      expect.objectContaining({ id: "vigirbyenpuls:3", categories: ["Skøjteløb"], indoor: false }),
      expect.objectContaining({ id: "vigirbyenpuls:4", categories: [], audience: ["børn"], indoor: true }),
      expect.objectContaining({ id: "vigirbyenpuls:6", categories: ["Skøjteløb"], audience: ["børn"], indoor: true }),
    ]);
  });

  test("fetchDay runs the real command, and every hall and the rink are on the map", async () => {
    const pages: Record<string, [string, string]> = {
      "/svoemmehaller/badeanstalten-spanien/arrangementer/gus": ["Badeanstalten Spanien", "Hver tirsdag kl. 18-19.30"],
      "/svoemmehaller/aarhus-svoemmestadion/saunagus-paa/gus": ["Aarhus Svømmestadion", "Hver tirsdag kl. 18"],
      "/svoemmehaller/lyseng-svoemmebad/pool-party/x": ["Lyseng Svømmebad", "7. januar 2031 kl. 18"],
      "/svoemmehaller/gellerupbadet/events/x": ["Gellerupbadet", "7. januar 2031 kl. 18"],
      "/skoejtebaner/rink/events-paa-skoejtebanen/x": ["Skøjtebanen i Thorkild Simonsens Park", "7. januar 2031 kl. 18"],
    };
    const ICE = "/skoejtehal-og-skoejtebane/aarhus-skoejtehal/aabningstider";
    const fake = (async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input instanceof Request ? input.url : input));
      if (pathname === "/sitemapxml") return new Response(`<urlset>${[...Object.keys(pages), ICE].map((p) => `<url><loc>https://vigirbyenpuls.dk${p}</loc></url>`).join("")}</urlset>`, { headers: { "content-type": "text/xml" } });
      const lines = (...ls: string[]) => new Response(`<!doctype html><html><body><div id="page-content">${ls.map((l) => `<p>${l}</p>`).join("")}</div></body></html>`, { headers: { "content-type": "text/html" } });
      if (pathname === ICE) return lines("Tirsdags-isdisco", "kl. 18-20", "7. januar 2031");
      const [hall, when] = pages[pathname]!;
      const crumbs = ["Vigirbyenpuls", "Steder", hall, "Events"].map((c) => `<span class="breadcrumb-item">${c}</span>`).join("");
      return new Response(`<!doctype html><html><body><div class="breadcrumb">${crumbs}</div><h1>Planted</h1><div id="page-content"><p>${when}</p></div></body></html>`, { headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("vigirbyenpuls", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(placed(AARHUS, r.items as any, new Map()).map((i) => [i.venue, i.time, areaOf(AARHUS, i.point!) !== null]).sort()).toEqual([...Object.values(pages).map(([hall]) => hall), "Aarhus Skøjtehal"].map((hall) => [hall, "18:00", true]).sort());
  });
});
