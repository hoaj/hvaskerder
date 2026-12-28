/** Events from Eventbrite's search, read by the eventbrite skill. Values are planted. */
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";

const DATE = "2030-12-20";
const row = (over: Record<string, unknown> = {}) => ({
  id: "111", title: "Planted Chess Night", date: DATE, time: "18:00", endTime: "21:00", venue: "Planted Bar", address: "1 Plantevej, 2200 København", point: { lat: 55.6, lng: 12.5 }, area: "kbh",
  priceText: null, priceDKK: null, free: true, soldOut: null, cancelled: false, url: "https://www.eventbrite.dk/e/111", ticketUrl: "https://www.eventbrite.dk/e/111", description: "A planted line.",
  categories: ["Hobbies & Special Interest"], organizerId: "9", ...over,
});

describe("eventbrite", () => {
  test("is a source of Copenhagen and Aarhus", () => {
    for (const city of [KBH, AARHUS]) expect(sourcesOf(city)).toContain("eventbrite");
  });

  test("an event at its place, free or unknown, linking to its page; only the asked day", () => {
    expect(itemsOf("eventbrite", { events: [row(), row({ date: "2030-12-21" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "eventbrite:111", title: "Planted Chess Night", time: "18:00", endTime: "21:00", venue: "Planted Bar", point: { lat: 55.6, lng: 12.5 }, free: true, priceMin: null,
        categories: ["Hobbies & Special Interest"], audience: [], indoor: null, url: "https://www.eventbrite.dk/e/111", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("for children by its tags; cancelled stays marked", () => {
    const [item] = itemsOf("eventbrite", { events: [row({ categories: ["Family & Education"], cancelled: true, free: null })] }, DATE);
    expect(item).toMatchObject({ audience: ["børn"], free: null, extra: { cancelled: true } });
  });

  test("fetchDay runs the real command on the program's answer and maps its rows", async () => {
    const dir = mkdtempSync(join(tmpdir(), "collect-eventbrite-test-"));
    const saved = process.env.EVENTBRITE_BIN;
    try {
      const event = {
        id: "222", name: "Planted Meetup", summary: null, start: `${DATE}T17:30`, end: null, timezone: "Europe/Copenhagen", online: false, cancelled: null, url: "https://www.eventbrite.dk/e/222",
        venue: { name: "Planted Hall", address: "2 Plantevej, 2200 København", city: "København", country: "DK", lat: null, lng: null }, organizerId: null, tags: [], image: null,
      };
      writeFileSync(join(dir, "answer"), JSON.stringify({ place: "planted", page: 1, pageCount: 1, total: 1, events: [event] }));
      const bin = join(dir, "bin");
      writeFileSync(bin, `#!/bin/sh\ncat ${join(dir, "answer")}\n`);
      chmodSync(bin, 0o755);
      // the command reads process.env, as on the server
      process.env.EVENTBRITE_BIN = bin;
      const r = await fetchDay("eventbrite", DATE, { deps: { stateRoot: dir } });
      expect(r.errors).toEqual([]);
      expect(r).toMatchObject({ calls: 1, complete: true });
      expect(r.items).toMatchObject([{ id: "eventbrite:222", title: "Planted Meetup", time: "17:30", venue: "Planted Hall", free: true }]);
    } finally {
      if (saved === undefined) delete process.env.EVENTBRITE_BIN;
      else process.env.EVENTBRITE_BIN = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
