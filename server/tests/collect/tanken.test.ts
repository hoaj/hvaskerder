/** Tanken, a bar in Copenhagen and in Aarhus, from the weekly rules of its calendar. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
const DATE = "2031-01-08"; // a Wednesday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-tanken-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const URL_ = "https://www.tankenkiosk.dk/pages/aktiviteter/planted.html";
const row = (over: Record<string, unknown> = {}) => ({
  id: "guldbergsgade-quiz-2031-01-08-1900", title: "Quiz", date: DATE, time: "19:00", endTime: "20:30", venue: "Tanken i Guldbergsgade", address: "Ahornsgade 24, 2200 København N", area: "kbh",
  priceDKK: null, free: null, priceText: null, cancelled: false, url: URL_, ticketUrl: null, description: "A planted line.", ...over,
});

describe("tanken", () => {
  test("is a source of both cities, and leads the calendars", () => {
    for (const city of [KBH, AARHUS]) {
      const sources = sourcesOf(city);
      expect(sources).toContain("tanken");
      for (const later of ["facebook", "kultunaut"] as const) expect(sources.indexOf("tanken")).toBeLessThan(sources.indexOf(later));
    }
  });

  test("a quiz is indoors, by its title or its text; a run is not; no price; only the asked day", () => {
    const rows = [
      row(),
      row({ id: "2", title: "TænkeTanken", description: "På Tanken elsker vi quizzer." }),
      row({ id: "3", title: "Tanken Runners", time: "17:00", endTime: "18:00" }),
      row({ id: "4", title: "Rundvisning", cancelled: true }),
      row({ id: "5", date: "2031-01-15" }),
    ];
    expect(itemsOf("tanken", { events: rows }, DATE)).toEqual([
      expect.objectContaining({
        id: "tanken:guldbergsgade-quiz-2031-01-08-1900", source: "tanken", kind: "event", title: "Quiz", date: DATE, time: "19:00", endTime: "20:30", venue: "Tanken i Guldbergsgade",
        address: "Ahornsgade 24, 2200 København N", area: "kbh", priceText: null, priceMin: null, priceMax: null, free: null, categories: ["Quiz"], indoor: true, url: URL_,
        extra: { description: "A planted line.", onSale: null },
      }),
      expect.objectContaining({ id: "tanken:2", categories: ["Quiz"], indoor: true }),
      expect.objectContaining({ id: "tanken:3", categories: ["Løb"], indoor: false }),
      expect.objectContaining({ id: "tanken:4", categories: [], indoor: true, extra: expect.objectContaining({ cancelled: true }) }),
    ]);
  });

  test("fetchDay runs the real command for the city's place and maps its rows", async () => {
    const entry = (location: string, weekday: number, title: string) => `{ location: "${location}", weekday: ${weekday}, title: "${title}", start: "19:00", end: "20:30", url: "/pages/aktiviteter/planted.html" }`;
    const js = `"use strict";\nconst eventData = [\n${[entry("graven", 3, "TænkeTanken"), entry("guldbergsgade", 3, "Quiz"), entry("guldbergsgade", 2, "Tanken Runners"), entry("vestergade", 3, "Odense")].join(",\n")}\n];\nconst locations = { graven: { name: "Graven" }, guldbergsgade: { name: "Guldbergsgade" } };\n`;
    const urls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      urls.push(url);
      return url.endsWith(".js")
        ? new Response(js, { headers: { "content-type": "text/javascript" } })
        : new Response(`<!doctype html><html><body><p class="detail-intro">A quiz.</p><div class="detail-description"><p>A planted line.</p></div></body></html>`, { headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    for (const [city, title, venue, area] of [[AARHUS, "TænkeTanken", "Tanken i Graven", "aarhus"], [KBH, "Quiz", "Tanken i Guldbergsgade", "kbh"]] as const) {
      const r = await fetchDay("tanken", DATE, { city, deps: { fetch: fake, stateRoot, retryDelays: [] } });
      expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
      expect(urls.splice(0)).toEqual(["https://www.tankenkiosk.dk/pages/aktiviteter/aktiviteter.js", URL_]);
      expect(r.items).toMatchObject([{ title, date: DATE, time: "19:00", endTime: "20:30", venue, area, url: URL_, categories: ["Quiz"], extra: { description: "A quiz. A planted line." } }]);
    }
  });
});
