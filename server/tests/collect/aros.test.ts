/** ARoS, Aarhus's art museum, from aros.dk. Values are planted. */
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
const DATE = "2030-12-18";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-aros-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "planted-tour-181230", title: "Planted Tour", soldOut: null, cancelled: false, date: DATE, time: "15:00", endTime: "15:45", categories: ["Rundvisning"], venue: "ARoS", address: "Aros Allé 2, 8000 Aarhus C", area: "aarhus", room: "Niv. 4",
  priceDKK: 50, free: false, priceText: "25 kr. med årskort / 50 kr. uden årskort. Ex. entré til museet.", ageFrom: null, url: "https://www.aros.dk/kalender/planted-tour-181230/", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("aros", { events: [row(over)] }, DATE)[0]!;

describe("aros", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("aros");
    expect(sourcesOf(KBH)).not.toContain("aros");
  });

  test("a tour with its price beside the entrance; only the asked day", () => {
    expect(itemsOf("aros", { events: [row(), row({ id: "planted-tour-191230", date: "2030-12-19" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "aros:planted-tour-181230", source: "aros", kind: "event", title: "Planted Tour", date: DATE, time: "15:00", endTime: "15:45", venue: "ARoS", address: "Aros Allé 2, 8000 Aarhus C", area: "aarhus",
        priceText: "25 kr. med årskort / 50 kr. uden årskort. Ex. entré til museet.", priceMin: 50, priceMax: 50, free: false, audience: [], categories: ["Rundvisning"], indoor: true,
        url: "https://www.aros.dk/kalender/planted-tour-181230/", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("children; the dome and the roof; free with a paid entrance; an age; sold out; cancelled", () => {
    expect(one({ categories: ["Børn og familier", "Workshop"] })).toMatchObject({ audience: ["børn"], categories: ["Workshop"] });
    expect(["As Seen Below", "Tagterrassen", null].map((room) => one({ room }).indoor)).toEqual([null, false, true]);
    expect(one({ priceDKK: null, free: null, priceText: "Gratis med årskort eller efter betalt entré." })).toMatchObject({ free: null, priceMin: null, priceText: "Gratis med årskort eller efter betalt entré." });
    expect(one({ ageFrom: 13 })).toMatchObject({ ageFrom: 13 });
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("fetchDay runs the real command on the calendar and the event's page, and the museum is on Aarhus's map", async () => {
    const asked: [string, unknown][] = [];
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      asked.push([url, init?.body ? JSON.parse(String(init.body)) : null]);
      if (url.endsWith("/api/events"))
        return Response.json({ events: [{ date: `${DATE}T00:00:00.0000000`, timeLabel: "Kl. 15:00 - 15:45", title: "UDSOLGT · Planted Tour", description: "", categoryLabels: ["Rundvisning"], url: "/kalender/planted-tour-181230/" }] });
      return new Response(
        `<!doctype html><html><body><main><div class="hero__info"><div class="hero__info-column"><p class="h4">Placering</p><p class="h3">Niv. 4</p></div><div class="hero__info-column"><p class="h4">Pris</p><p class="h3">50 kr. ex. entré til museet</p></div></div><div class="text-standard rte"><p>A planted line.</p></div></main></body></html>`,
        { headers: { "content-type": "text/html; charset=utf-8" } },
      );
    }) as unknown as typeof fetch;
    const r = await fetchDay("aros", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(asked).toEqual([
      ["https://www.aros.dk/api/events", { culture: "da-DK", categoryIds: [], startDate: DATE, endDate: DATE }],
      ["https://www.aros.dk/kalender/planted-tour-181230/", null],
    ]);
    expect(r.items).toMatchObject([{ id: "aros:planted-tour-181230", title: "Planted Tour", time: "15:00", venue: "ARoS", area: "aarhus", priceMin: 50, extra: { onSale: false } }]);
    expect(placed(AARHUS, r.items as any, new Map()).map((i) => areaOf(AARHUS, i.point!))).toEqual(["aarhus"]);
  });
});
