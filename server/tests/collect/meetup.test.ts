/** Events from Meetup's search, read by the meetup skill. Values are planted. */
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { promptOf } from "../../src/analyse";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";

const DATE = "2030-12-20";
const row = (over: Record<string, unknown> = {}) => ({
  id: "111", title: "Planted Philosophy Night", date: DATE, time: "19:00", endTime: "21:00", venue: "Planted Café", address: "Plantevej 1, 2200 København", point: { lat: 55.6, lng: 12.5 }, area: "kbh",
  priceText: null, priceDKK: null, free: null, soldOut: null, cancelled: false, url: "https://www.meetup.com/planted/events/111/", ticketUrl: "https://www.meetup.com/planted/events/111/",
  description: "A planted line.", categories: ["Science & Education"], group: "Planted Group", ...over,
});

describe("meetup", () => {
  test("is a source of Copenhagen and Aarhus", () => {
    for (const city of [KBH, AARHUS]) expect(sourcesOf(city)).toContain("meetup");
  });

  test("an event at its place, price unknown, linking to its page; only the asked day", () => {
    expect(itemsOf("meetup", { events: [row(), row({ date: "2030-12-21" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "meetup:111", title: "Planted Philosophy Night", time: "19:00", endTime: "21:00", venue: "Planted Café", point: { lat: 55.6, lng: 12.5 }, free: null,
        categories: ["Science & Education"], indoor: null, url: "https://www.meetup.com/planted/events/111/", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("a run is Løb and outdoors, a hike outdoors; a DKK fee is the price; sold out and cancelled stay marked", () => {
    const [run, hike, paid] = itemsOf("meetup", {
      events: [
        row({ id: "1", title: "Planted Social Run", categories: ["Sports & Fitness"] }),
        row({ id: "2", title: "Planted 12 km Hike", categories: ["Sports & Fitness"] }),
        row({ id: "3", priceDKK: 50, soldOut: true, cancelled: true }),
      ],
    }, DATE);
    expect(run).toMatchObject({ categories: ["Løb", "Sports & Fitness"], indoor: false });
    expect(hike).toMatchObject({ categories: ["Sports & Fitness"], indoor: false });
    expect(paid).toMatchObject({ priceMin: 50, extra: { onSale: false, cancelled: true } });
  });

  test("«No Meetup fee» is the price's words, read by the analysis, never free and never shown as a price", () => {
    const [item] = itemsOf("meetup", { events: [row({ priceText: "No Meetup fee" })] }, DATE);
    expect(item).toMatchObject({ priceText: "No Meetup fee", priceMin: null, free: null });
    const line = promptOf(KBH).split("\n").find((l) => l.startsWith("free:"));
    expect(line).toContain('Price "No Meetup fee"');
    expect(line).toContain("comes first");
  });

  test("fetchDay runs the real command on the program's answer and maps its rows", async () => {
    const dir = mkdtempSync(join(tmpdir(), "collect-meetup-test-"));
    const saved = process.env.MEETUP_BIN;
    try {
      const event = {
        id: "222", url: "https://www.meetup.com/planted/events/222/", name: "Planted Language Café", description: null, startUtc: `${DATE}T16:30:00.000Z`, endUtc: null,
        locationType: "offline", status: "active", venue: { name: "Planted Hall", fullAddress: "Plantevej 2, 2200 København, Denmark", city: "København", postalCode: "2200", latitude: 55.61, longitude: 12.51 },
        group: { name: "Planted Group", isPrivate: false, category: "Language & Ethnic Identity" }, topics: [], isFree: true, priceMin: 0, currency: null, guestCount: 4, capacity: null, rsvpsClosed: false,
      };
      writeFileSync(join(dir, "answer"), JSON.stringify({ place: {}, category: null, events: [event], nextCursor: null }));
      const bin = join(dir, "bin");
      writeFileSync(bin, `#!/bin/sh\ncat ${join(dir, "answer")}\n`);
      chmodSync(bin, 0o755);
      // the command reads process.env, as on the server
      process.env.MEETUP_BIN = bin;
      const r = await fetchDay("meetup", DATE, { deps: { stateRoot: dir } });
      expect(r.errors).toEqual([]);
      expect(r).toMatchObject({ calls: 1, complete: true });
      expect(r.items).toMatchObject([{ id: "meetup:222", title: "Planted Language Café", time: "17:30", venue: "Planted Hall", point: { lat: 55.61, lng: 12.51 } }]);
    } finally {
      if (saved === undefined) delete process.env.MEETUP_BIN;
      else process.env.MEETUP_BIN = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
