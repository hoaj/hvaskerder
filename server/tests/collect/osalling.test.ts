/** Øsal Ling in Aarhus, from its programme. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import AARHUS from "../../cities/aarhus";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
const DATE = "2031-01-06"; // a Monday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-osalling-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: `${DATE}:19:00`, title: "Mandagsmeditation", date: DATE, time: "19:00", endTime: "20:30", venue: "Øsal Ling", address: "Fredensgade 39C, 8000 Aarhus C", area: "aarhus", priceDKK: 40, free: false, priceText: "40 kr.",
  cancelled: false, url: "https://www.osalling.dk/dagskalender", ticketUrl: null, description: "A planted line.", ...over,
});

describe("osalling", () => {
  test("is a source of Aarhus", () => expect(sourcesOf(AARHUS)).toContain("osalling"));

  test("its title says what it is", () => {
    const titles = ["Mandagsmeditation", "Stilledag", "Undervisning m. Planted", "Dharmalærer Planted om planter", "Åbent tempel & bogcafé"];
    expect(itemsOf("osalling", { events: titles.map((title, i) => row({ id: String(i), title })) }, DATE).map((i) => i.categories)).toEqual([["Meditation"], ["Meditation"], ["Foredrag"], ["Foredrag"], []]);
    expect(itemsOf("osalling", { events: [row()] }, DATE)[0]).toMatchObject({ id: `osalling:${DATE}:19:00`, priceMin: 40, free: false, indoor: true, venue: "Øsal Ling" });
  });

  test("fetchDay runs the real command, which reads the file the site hands over", async () => {
    const words = ["2031", "Øsal Lings program 1. halvår"];
    for (const d = new Date(Date.UTC(2031, 0, 1)); d.getUTCMonth() < 6; d.setUTCDate(d.getUTCDate() + 1)) {
      words.push(["Sø", "Ma", "Ti", "On", "To", "Fr", "Lø"][d.getUTCDay()]!, String(d.getUTCDate()), ...(d.toISOString().startsWith(DATE) ? ["kl. 19 - 20.30: Mandagsmeditation"] : []));
    }
    const pdf = Buffer.concat([Buffer.from("%PDF-1.7\nstream\n"), deflateSync(Buffer.from(words.map((w) => `[(${w})] TJ`).join("\n"), "latin1")), Buffer.from("\nendstream")]);
    const hosts: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      hosts.push(url.host);
      if (url.host !== "www.osalling.dk") return new Response(pdf, { headers: { "content-type": "application/pdf" } });
      if (url.pathname.startsWith("/s/")) return new Response(null, { status: 302, headers: { location: "https://static1.squarespace.com/static/1/kalender.pdf" } });
      const main = url.pathname === "/dagskalender" ? '<a href="/s/kalender-1-halvar-31.pdf">HER</a>' : "<h1>Mandags meditation</h1><p>Deltagergebyr: 40 kr.</p>";
      return new Response(`<html><body><main>${main}</main></body></html>`, { headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("osalling", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true, items: [{ title: "Mandagsmeditation", time: "19:00", endTime: "20:30", priceMin: 40, categories: ["Meditation"] }] });
    expect(hosts).toEqual(["www.osalling.dk", "www.osalling.dk", "static1.squarespace.com", "www.osalling.dk"]);
  }, 20_000);
});
