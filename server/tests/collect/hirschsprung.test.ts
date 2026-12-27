/** The tours and evenings of Den Hirschsprungske Samling, from the list on hirschsprung.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { placed } from "../../src/places";
import { areaOf } from "../../src/places/areas";
const DATE = "2031-01-08"; // a Wednesday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-hirschsprung-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "tour-2031-01-08-1400", title: "Planted tour", type: "Omvisning", date: DATE, time: "14:00", endTime: "14:45", venue: "Den Hirschsprungske Samling", address: "Stockholmsgade 20, 2100 København Ø", area: "kbh",
  priceDKK: null, free: null, priceText: "Normal entrébillet til museet.", soldOut: null, cancelled: false, url: "https://www.hirschsprung.dk/det-sker/tour", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("hirschsprung", { events: [row(over)] }, DATE)[0]!;
/** The point the city's table has for the row's house. */
const pointOf = (over: Record<string, unknown>) => placed(KBH, [one(over)] as any, new Map())[0]!.point;
const html = (body: string) => new Response(`<!doctype html><html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });

describe("hirschsprung", () => {
  test("is Copenhagen's, and leads the calendars", () => {
    const sources = sourcesOf(KBH);
    expect(sources).toContain("hirschsprung");
    for (const later of ["facebook", "kultunaut"] as const) expect(sources.indexOf("hirschsprung")).toBeLessThan(sources.indexOf(later));
  });

  test("a tour with the entrance ticket is not free; it is on the map; only the asked day", () => {
    expect(itemsOf("hirschsprung", { events: [row(), row({ id: "2", date: "2031-01-12" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "hirschsprung:tour-2031-01-08-1400", source: "hirschsprung", kind: "event", title: "Planted tour", date: DATE, time: "14:00", endTime: "14:45", venue: "Den Hirschsprungske Samling", address: "Stockholmsgade 20, 2100 København Ø", area: "kbh",
        priceText: "Normal entrébillet til museet.", priceMin: null, priceMax: null, free: null, categories: ["Omvisning"], indoor: true, extra: { description: "A planted line.", onSale: null },
      }),
    ]);
    expect(areaOf(KBH, pointOf({})!)).not.toBeNull();
  });

  test("the museum's word for it, where it says something; sold out", () => {
    expect(["Foredrag", "Workshop", "Arrangement", null].map((type) => one({ type }).categories)).toEqual([["Foredrag"], ["Workshop"], [], []]);
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
  });

  test("fetchDay runs the real command on the list and the event's page", async () => {
    const asked: string[] = [];
    const link = (when: string) => `<li><a href="/det-sker/tour"><h5 class="exhibition__tag">Omvisning</h5><h3 class="exhibition__title">Planted tour</h3><h4 class="exhibition__date">${when}</h4></a></li>`;
    const fake = (async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input instanceof Request ? input.url : input));
      asked.push(pathname);
      return pathname === "/det-sker"
        ? html(`<main id="main-content"><div class="list__container"><ul>${link("8. januar 2031, 14.00 - 14.45")}${link("12. januar 2031, 14.00")}</ul></div></main>`)
        : html('<main id="main-content"><article><div class="article__section">Pris: Normal entrébillet til museet.</div></article></main><footer><div class="foldable"><div>Den Hirschsprungske Samling<br>Stockholmsgade 20<br>2100 København Ø</div></div></footer>');
    }) as unknown as typeof fetch;
    const r = await fetchDay("hirschsprung", DATE, { city: KBH, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(asked).toEqual(["/det-sker", "/det-sker/tour"]);
    expect(r.items).toMatchObject([{ id: "hirschsprung:tour-2031-01-08-1400", endTime: "14:45", priceText: "Normal entrébillet til museet.", free: null }]);
  });
});
