/** Dokk1 in Aarhus, from its own calendar. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";

const DATE = "2031-01-09";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-dokk1-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "20", title: "Robotten Ibber", date: DATE, time: "11:00", endTime: "12:00", venue: "Dokk1", address: "Hack Kampmanns Plads 2, 8000 Aarhus C", area: "aarhus",
  categories: ["Børn", "Lyd og musik"], priceDKK: 20, free: false, priceText: "20,-", soldOut: false, cancelled: false, url: "https://dokk1.dk/det-sker/planted",
  ticketUrl: "https://pretix.eu/aakb/planted", description: "A planted line.", ...over,
});

describe("dokk1", () => {
  test("is a source of Aarhus", () => expect(sourcesOf(AARHUS)).toContain("dokk1"));

  test("its children's events are for children, and a cancelled one stays cancelled", () => {
    expect(itemsOf("dokk1", { events: [row()] }, DATE)[0]).toMatchObject({
      id: "dokk1:20", venue: "Dokk1", priceMin: 20, free: false, indoor: true, audience: ["børn"], categories: ["Lyd og musik"],
    });
    expect(itemsOf("dokk1", { events: [row({ id: "30", categories: ["Litteratur"], cancelled: true })] }, DATE)[0]).toMatchObject({
      audience: [], categories: ["Litteratur"], extra: { cancelled: true },
    });
  });

  test("fetchDay runs the real command, which reads the list and the event's page", async () => {
    const paths: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      paths.push(url.pathname);
      const body =
        url.pathname === "/alle-arrangementer"
          ? `<div class="views-infinite-scroll-content-wrapper"><div class="occurrence-wrapper" data-from-time="${DATE}" data-to-time="${DATE}" occurrence-id="20">
              <div class="hidden occurrence-dates"><span occurrence-id="20"><span>Fre. 9. jan.</span> | 11:00 - 12:00</span></div>
              <a href='/det-sker/planted'><h5><span>Robotten Ibber</span></h5></a><p class='small event-list-item-text mb-0'>Børn, Lyd og musik</p></div></div>`
          : `<article><div class="col-lg-7"><p>A planted line.</p></div><ul class="list-group"><li class="list-group-item"><p class="small mb-0">Pris</p><p class="mb-0">20,-</p></li></ul></article>`;
      return new Response(`<html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("dokk1", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true, items: [{ title: "Robotten Ibber", time: "11:00", endTime: "12:00", priceMin: 20, audience: ["børn"], categories: ["Lyd og musik"] }] });
    expect(paths).toEqual(["/alle-arrangementer", "/det-sker/planted"]);
  }, 20_000);
});
