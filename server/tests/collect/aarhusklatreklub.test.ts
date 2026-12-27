/** The open Fridays of Aarhus Klatreklub, from the club's calendar and its front page. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { sourcesOf } from "../../src/collect/types";
import { placed } from "../../src/places";
import { areaOf } from "../../src/places/areas";

const DATE = "2031-01-10"; // a Friday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-aarhusklatreklub-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));

describe("aarhusklatreklub", () => {
  test("is a source of Aarhus alone, before the calendars", () => {
    expect(sourcesOf(AARHUS).indexOf("aarhusklatreklub")).toBeLessThan(sourcesOf(AARHUS).indexOf("kultunaut"));
    expect(sourcesOf(KBH)).not.toContain("aarhusklatreklub");
  });

  test("fetchDay runs the real command: the open Friday, not the members' own, on the map", async () => {
    const entry = (title: string, id: number) => ({ title, start: `${DATE}T16:00`, end: `${DATE}T19:00`, calendarEventTimeID: id, allDay: false, isClosingDay: false });
    const fake = (async (input: RequestInfo | URL) =>
      String(input instanceof Request ? input.url : input).includes("calendarj")
        ? Response.json([entry("ÅBEN FREDAG", 1), entry("Talentholdet", 2)])
        : new Response(`<!doctype html><html><body><main><div class="sqs-html-content"><h2>ÅBEN FREDAG</h2><p>Det koster 95 kr. for alle aldre.</p></div></main></body></html>`, { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    const r = await fetchDay("aarhusklatreklub", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(r.items).toEqual([
      expect.objectContaining({
        id: "aarhusklatreklub:1", kind: "event", title: "Åben fredag: klatring og bouldering", date: DATE, time: "16:00", endTime: "19:00", venue: "Aarhus Klatreklub", address: "Karen Blixens Boulevard 27E, 8220 Brabrand",
        area: "aarhus", priceText: "Det koster 95 kr. for alle aldre.", priceMin: 95, priceMax: 95, free: false, categories: ["Klatring"], indoor: true, url: "https://www.aarhusklatreklub.dk/",
      }),
    ]);
    expect(placed(AARHUS, r.items as any, new Map()).map((i) => areaOf(AARHUS, i.point!) !== null)).toEqual([true]);
  });
});
