/** DGI Byen: the saunagus in Saunahuset of Vandkulturhuset, from its booking list on Halbooking, and its own calendar's events. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
import { toEvents } from "../../src/events";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-dgibyen-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "70001", title: "Saunagus 60 min.", date: DATE, time: "14:45", endTime: "15:45", venue: "DGI Byen", address: "Tietgensgade 65, 1704 København V", area: "kbh",
  priceDKK: 200, free: false, priceText: "200 kr. inkl. adgang til Vandkulturhuset", soldOut: null, cancelled: false,
  url: "https://dgi-byen.halbooking.dk/newlook/proc_vishold.asp?hold=70001", ticketUrl: "https://dgi-byen.halbooking.dk/newlook/proc_vishold.asp?hold=70001",
  description: "Vandkulturhuset: Saunahuset. Gusmester: Planted Gusmester", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("dgibyen", { events: [row(over)] }, DATE)[0]!;

describe("dgibyen", () => {
  test("is a source", () => expect(SOURCES).toContain("dgibyen"));

  test("a saunagus class with its drop-in price, indoors, from 16; only the asked day", () => {
    expect(itemsOf("dgibyen", { events: [row(), row({ id: "70002", date: "2030-12-21" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "dgibyen:70001", source: "dgibyen", kind: "event", title: "Saunagus 60 min.", date: DATE, time: "14:45", endTime: "15:45", venue: "DGI Byen",
        address: "Tietgensgade 65, 1704 København V", priceText: "200 kr. inkl. adgang til Vandkulturhuset", priceMin: 200, priceMax: 200, free: false, ageFrom: 16, audience: [],
        categories: ["Saunagus"], indoor: true, url: "https://dgi-byen.halbooking.dk/newlook/proc_vishold.asp?hold=70001",
        extra: { description: "Vandkulturhuset: Saunahuset. Gusmester: Planted Gusmester", onSale: null },
      }),
    ]);
  });

  test("a New Year event, a full class, one with no price, a cancelled one", () => {
    expect(one({ title: "Nytårs Saunagus - Planted", priceDKK: 279, priceText: "279 kr. inkl. adgang til Vandkulturhuset" })).toMatchObject({ categories: ["Saunagus"], priceMin: 279 });
    expect(one({ soldOut: true })).toMatchObject({ extra: { onSale: false } });
    expect(one({ priceDKK: null, free: null, priceText: null })).toMatchObject({ priceMin: null, priceMax: null, free: null, priceText: null });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("an event of the calendar has its own age and audience, not the saunagus's, whatever its title", () => {
    const own = { id: "planted-id", title: "Planted fest med gustne grin", category: "Event", audience: ["Voksne"], ageFrom: null, venue: "DGI Byen, Vandkulturhuset", description: "Planted tekst", url: "https://www.dgibyen.dk/da/dgi-byens-kalender/planted" };
    expect(one(own)).toMatchObject({ id: "dgibyen:planted-id", ageFrom: null, audience: ["voksne"], categories: ["Event"], venue: "DGI Byen, Vandkulturhuset", url: own.url });
    expect(one({ ...own, category: "Camp", audience: ["For større børn og unge"], ageFrom: 7 })).toMatchObject({ ageFrom: 7, audience: ["børn", "unge"], categories: ["Camp"] });
    expect(one({ ...own, audience: ["Alle"], priceDKK: 325, priceMaxDKK: 649, priceText: "325-649 kr." })).toMatchObject({ audience: [], priceMin: 325, priceMax: 649 });
    expect(one({ ...own, priceDKK: 70, priceText: "Fra 70 kr." })).toMatchObject({ priceMin: 70, priceMax: null });
  });

  test("an event the calendar and MATO's Instagram post both have is one, with the calendar's start and price", () => {
    const own = one({ id: "planted-id", title: "Planted By Night", category: "Event", audience: ["Voksne"], ageFrom: 20, time: "18:40", endTime: "20:30", venue: "DGI Byen, Vandkulturhuset", priceDKK: 110, priceText: "110 kr." });
    const mato = itemsOf("mato", { events: [{ id: "m1", title: "Planted by night", date: DATE, time: "18:40", endTime: null, venue: "Vandkulturhuset", address: null, area: "kbh", categories: ["Sports"], url: "https://www.instagram.com/p/planted/" }] }, DATE);
    const events = toEvents([...mato, own, one({})], DATE);
    expect(events.map((e) => [e.title, e.start, e.price.min, e.links.map((l) => l.source)])).toEqual([
      ["Saunagus 60 min.", `${DATE}T14:45`, 200, ["dgibyen"]],
      ["Planted By Night", `${DATE}T18:40`, 110, ["dgibyen", "mato"]],
    ]);
  });

  test("fetchDay runs the real command on the list and the calendar and maps their rows", async () => {
    const urls: string[] = [];
    const hold = (id: number, date: string, status: string, price: string | null) => `<tr class='infinite-item' id='item${id}'>
<td class='liste_narrow'><table><tr><td><div class='hold'><div class='holdinfo'><span class='strong'>Saunagus 60 min.</span><br>${date}<br>14:45 - 15:45<br>Vandkulturhuset: Saunahuset<br>Planted Gusmester<br>${status}${price ? `<br>DKK  ${price}` : ""}</div></div></td></tr></table></td></tr>`;
    const page = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><table><tbody class='infinite-container waypoint'>
${hold(70001, "Fre 20. dec 2030", "+9 ledige pladser", "200,00")}${hold(70002, "Fre 20. dec 2030", "Optaget, også på venteliste", null)}${hold(70003, "Lør 21. dec 2030", "+9 ledige pladser", "200,00")}
</tbody></table><a class='infinite-more-link' href='proc_liste.asp?liste=liste1&amp;dato=21-12-2030&amp;forrigetype=230&amp;seson=0&amp;scroll=0'></a></body></html>`;
    const tag = (name: string) => [{ name }];
    const event = { id: "planted-id", route: { path: "/da/dgi-byens-kalender/planted" }, properties: { title: "Planted Aften", dateText: "20. december", sortingDate: `${DATE}T00:00:00`, timeSpan: "18:40-20:30", subjectTag: tag("Event"), targetGroup: tag("Voksne"), prices: null, link: null, description: "Planted tekst" } };
    const calendar = `<!DOCTYPE html><html><body><script>self.__next_f.push(${JSON.stringify([1, `3e:["$","$L42",null,{"events":${JSON.stringify({ "2030-12-01T00:00:00.000Z": [event] })}}]\n`])})</script></body></html>`;
    const fake = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      urls.push(url);
      return new Response(url.startsWith("https://www.dgibyen.dk/") ? calendar : page, { headers: { "content-type": "text/html; charset=utf-8" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("dgibyen", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    // the page ends after the day, so its next page is not asked for
    expect(urls).toEqual(["https://dgi-byen.halbooking.dk/newlook/proc_liste.asp?kategori=508", "https://www.dgibyen.dk/da/dgi-byens-kalender"]);
    expect(r.items).toMatchObject([
      { id: "dgibyen:70001", title: "Saunagus 60 min.", time: "14:45", endTime: "15:45", priceMin: 200, extra: { description: "Vandkulturhuset: Saunahuset. Gusmester: Planted Gusmester", onSale: null } },
      { id: "dgibyen:70002", priceMin: 200, extra: { onSale: false } },
      { id: "dgibyen:planted-id", title: "Planted Aften", time: "18:40", endTime: "20:30", ageFrom: null, categories: ["Event"], url: "https://www.dgibyen.dk/da/dgi-byens-kalender/planted" },
    ]);
  });
});
