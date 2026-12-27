/** The single talks of Københavns Folkeuniversitet, from fukbh.dk. Values are planted. */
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
const stateRoot = mkdtempSync(join(tmpdir(), "collect-kbhfolkeuni-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "planted", title: "Planted talk", subject: "samfund", date: DATE, time: "17:15", endTime: "19:00", venue: "Domkirkens Hus", address: "Fiolstræde 4, 1171 København K", area: "kbh",
  priceDKK: 200, free: false, priceText: "Kr. 200,-", soldOut: null, cancelled: false, url: "https://www.fukbh.dk/program/samfund/planted", description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("kbhfolkeuni", { events: [row(over)] }, DATE)[0]!;
/** The point the city's table has for the row's house. */
const pointOf = (over: Record<string, unknown>) => placed(KBH, [one(over)] as any, new Map())[0]!.point;
const html = (body: string) => new Response(`<!doctype html><html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });

describe("kbhfolkeuni", () => {
  test("is Copenhagen's, and leads the calendars", () => {
    const sources = sourcesOf(KBH);
    expect(sources).toContain("kbhfolkeuni");
    for (const later of ["facebook", "kultunaut"] as const) expect(sources.indexOf("kbhfolkeuni")).toBeLessThan(sources.indexOf(later));
  });

  test("a talk with its price; only the asked day; a waiting list is sold out", () => {
    expect(itemsOf("kbhfolkeuni", { events: [row(), row({ id: "2", date: "2031-01-09" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "kbhfolkeuni:planted", source: "kbhfolkeuni", kind: "event", title: "Planted talk", date: DATE, time: "17:15", endTime: "19:00", venue: "Domkirkens Hus", address: "Fiolstræde 4, 1171 København K", area: "kbh",
        priceText: "Kr. 200,-", priceMin: 200, priceMax: 200, free: false, categories: ["Foredrag"], indoor: true, extra: { description: "A planted line.", onSale: null },
      }),
    ]);
    expect(one({ soldOut: true, cancelled: true }).extra).toMatchObject({ onSale: false, cancelled: true });
  });

  test("what is no talk, by its title; a city walk is outdoors", () => {
    const kinds = (title: string) => [one({ title }).categories[0], one({ title }).indoor];
    expect(["Byvandring: Planted", "Laboratoriebesøg: Planted", "Forelæsning og filmvisning: Planted", "Lørdagsfilm: Planted", "Forelæsning og forestilling: Planted", "Temadag: Planted"].map(kinds)).toEqual([["Byvandring", false], ["Omvisning", true], ["Film", true], ["Film", true], ["Teater", true], ["Foredrag", true]]);
  });

  test("the houses it uses are on the map", () => {
    const houses = ["Læderstræde 34, 1201 København K", "Fiolstræde 4, 1171 København K", "Fiolstræde 1, 1171 København K", "Gammeltoftsgade 15, 1355 København K", "Gothersgade 55, 1123 København K", "Halmtorvet 9, 1700 København V", "Solbjerg Plads 3, 2000 Frederiksberg", "Allegade 7-9, 2000 Frederiksberg"];
    expect(houses.map((address) => areaOf(KBH, pointOf({ address })!))).toEqual(["1", "1", "1", "1", "1", "4", "frederiksberg", "frederiksberg"]);
  });

  test("fetchDay runs the real command on the programme and the talk's page", async () => {
    const asked: string[] = [];
    const card = (slug: string, end: string) => `<a href="/program/samfund/${slug}" class="card"><h3>Planted talk</h3><div class="stock-label">Venteliste</div><ul><li>Startdato: onsdag d. 8. januar 2031 kl. 17:15 - 19:00</li><li>Slutdato: onsdag d. ${end}</li><li>Sted: CBS, Solbjerg Plads 3, 2000 Frederiksberg Lokale: S12</li><li>Pris: Kr. 220,-</li></ul></a>`;
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      asked.push(url.pathname + url.search);
      return url.pathname === "/program"
        ? html(`<div id="courselist"><p class="h5">Viser 2 ud af 2 hold</p><div class="course-list">${card("planted", "8. januar 2031")}${card("course", "29. januar 2031")}</div></div>`)
        : html('<div class="course-page"><div class="prose"><p>Ved en forsker</p></div></div>');
    }) as unknown as typeof fetch;
    const r = await fetchDay("kbhfolkeuni", DATE, { city: KBH, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(asked).toEqual(["/program?month=1&sort=startdate&p=0", "/program/samfund/planted"]);
    expect(r.items).toMatchObject([{ id: "kbhfolkeuni:planted", venue: "CBS", address: "Solbjerg Plads 3, 2000 Frederiksberg", priceMin: 220, extra: { onSale: false } }]);
  });
});
