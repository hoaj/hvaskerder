/** Luma: events in Copenhagen and Frederiksberg from Luma's search near Copenhagen and four hosts' calendars, read by the luma program of hoaj/luma-plugin. Values are planted. */
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf, SOURCE_DEFS } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";

const DATE = "2030-12-24";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-luma-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));

const row = (over: Record<string, unknown> = {}) => ({
  id: "evt-planted1", title: "Planted Runners", date: DATE, time: "07:00", endTime: "08:00", venue: "Planted Bageri", address: "Vesterbrogade 196, 1800 Frederiksberg",
  point: { lat: 55.67, lng: 12.53 }, area: "kbh", priceDKK: 0, free: true, priceText: "Gratis", soldOut: null, cancelled: false, categories: ["Fitness", "Running"],
  url: "https://luma.com/planted1", ticketUrl: "https://luma.com/planted1", description: "Vi løber 5 km", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("luma", { events: [row(over)] }, DATE)[0]!;

describe("luma", () => {
  test("is a source, read with plain fetch", () => {
    expect(SOURCES).toContain("luma");
    expect(SOURCE_DEFS.luma.fromChrome).toBeUndefined();
  });

  test("a free run, outdoors, at the place's own point; only the asked day", () => {
    expect(itemsOf("luma", { events: [row(), row({ id: "evt-planted2", date: "2030-12-31" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "luma:evt-planted1", source: "luma", kind: "event", title: "Planted Runners", date: DATE, time: "07:00", endTime: "08:00", venue: "Planted Bageri",
        address: "Vesterbrogade 196, 1800 Frederiksberg", point: { lat: 55.67, lng: 12.53 }, area: "kbh", priceText: "Gratis", priceMin: 0, priceMax: 0, free: true,
        audience: [], categories: ["Løb", "Fitness"], indoor: false, url: "https://luma.com/planted1", extra: { description: "Vi løber 5 km", onSale: null },
      }),
    ]);
  });

  test("a quiz, a paid party with a range of tickets that is sold out, a meetup in Luma's own words, a cancelled one", () => {
    expect(one({ title: "XMAS QUIZ NIGHT by Planted", categories: ["Games"] })).toMatchObject({ categories: ["Quiz", "Games"], indoor: null });
    expect(one({ title: "Rooftop Party", priceDKK: 1499, free: false, priceText: "1.499-2.000 kr.", soldOut: true, categories: ["Food & Drink"] })).toMatchObject({
      priceMin: 1499, priceMax: null, free: false, categories: ["Food & Drink"], extra: { onSale: false },
    });
    expect(one({ title: "Planted Demo Night", priceDKK: 150, free: false, priceText: "150 kr.", categories: ["AI", "Tech"] })).toMatchObject({ priceMin: 150, priceMax: 150, categories: ["AI", "Tech"] });
    expect(one({ priceDKK: 50, free: false, priceText: "Fra 50 kr. (betal hvad du vil)" })).toMatchObject({ priceMin: 50, priceMax: null });
    expect(one({ priceText: "Gratis eller op til 300 kr." })).toMatchObject({ priceMin: 0, priceMax: null, free: true });
    expect(one({ title: "Nytårsløb", categories: [] })).toMatchObject({ categories: ["Løb"], indoor: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("fetchDay runs the real command on the luma program's lists and event pages, and maps its rows", async () => {
    const dir = mkdtempSync(join(tmpdir(), "collect-luma-bin-"));
    const saved = process.env.LUMA_BIN;
    try {
      const event = (id: string, start: string, full: string) => ({
        id, external: false, url: `https://luma.com/${id.slice(4)}`, name: "Planted Runners", startUtc: start, endUtc: null, locationType: "offline", visibility: "public",
        venue: { name: "Planted Bageri", fullAddress: full, countryCode: "DK", latitude: 55.67, longitude: 12.53 }, isFree: true, priceMin: 0, priceMax: 0, currency: null, registration: "open",
      });
      const one = event("evt-planted1", "2030-12-24T06:00:00.000Z", "Planted Bageri, Vesterbrogade 196, 1800 Frederiksberg, Denmark");
      writeFileSync(join(dir, "search"), JSON.stringify({ events: [one, event("evt-planted2", "2030-12-24T08:00:00.000Z", "Planted Bageri, Strandvejen 1, 2900 Hellerup, Denmark")], nextCursor: null }));
      writeFileSync(join(dir, "calendar"), JSON.stringify({ events: [], nextCursor: null }));
      writeFileSync(join(dir, "show"), JSON.stringify({ ...one, description: "A & B", categories: ["Running"], soldOut: false, ticketTypes: [{ flexible: false, available: true, membersOnly: false }] }));
      const bin = join(dir, "bin");
      writeFileSync(bin, `#!/bin/sh\necho "$1 $2" >> ${join(dir, "calls")}\ncase "$1" in event) [ "$2" = search ] && cat ${join(dir, "search")} || cat ${join(dir, "show")};; *) cat ${join(dir, "calendar")};; esac\n`);
      chmodSync(bin, 0o755);
      // the command reads process.env, as on the server
      process.env.LUMA_BIN = bin;
      const r = await fetchDay("luma", DATE, { deps: { stateRoot } });
      expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
      expect(readFileSync(join(dir, "calls"), "utf8").trim().split("\n")).toEqual(["event search", "calendar events", "calendar events", "calendar events", "calendar events", "event show"]);
      expect(r.items).toMatchObject([{ id: "luma:evt-planted1", title: "Planted Runners", time: "07:00", endTime: null, venue: "Planted Bageri", point: { lat: 55.67, lng: 12.53 }, free: true, categories: ["Løb"], extra: { description: "A & B" } }]);
    } finally {
      if (saved === undefined) delete process.env.LUMA_BIN;
      else process.env.LUMA_BIN = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
