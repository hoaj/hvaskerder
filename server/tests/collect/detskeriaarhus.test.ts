/** Aarhus Kommune's event database, Det sker i Aarhus. Values are planted. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";

const DATE = "2030-12-16";
const KEY = "DETSKERIAARHUS_API_KEY";
const own = process.env[KEY];
const stateRoot = mkdtempSync(join(tmpdir(), "collect-detskeriaarhus-test-"));
beforeAll(() => void (process.env[KEY] = "planted-key"));
afterAll(() => {
  if (own === undefined) delete process.env[KEY];
  else process.env[KEY] = own;
  rmSync(stateRoot, { recursive: true, force: true });
});
const row = (over: Record<string, unknown> = {}) => ({
  id: "11", title: "Planted Bingo", date: DATE, time: "14:00", endTime: "16:30", venue: "Folkehuset Planted", address: "Planted Gade 2, 8000 Aarhus C", point: { lat: 56.15, lng: 10.21 }, area: "aarhus", organiser: "Planted Folk",
  tags: ["Banko", "8000 aarhus c", "Folkehus", "Senior"], priceMinDKK: 20, priceMaxDKK: 40, priceText: "20-40 kr.", free: false, soldOut: null, cancelled: false, url: "https://aarhusguiden.dk/begivenheder?id=8", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("detskeriaarhus", { events: [row(over)] }, DATE)[0]!;

describe("detskeriaarhus", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("detskeriaarhus");
    expect(sourcesOf(KBH)).not.toContain("detskeriaarhus");
  });

  test("an afternoon in a Folkehus with its own point; only the tags that say what it is", () => {
    expect(itemsOf("detskeriaarhus", { events: [row(), row({ id: "12", date: "2030-12-17" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "detskeriaarhus:11", source: "detskeriaarhus", title: "Planted Bingo", date: DATE, time: "14:00", endTime: "16:30", venue: "Folkehuset Planted", address: "Planted Gade 2, 8000 Aarhus C", point: { lat: 56.15, lng: 10.21 }, area: "aarhus",
        priceText: "20-40 kr.", priceMin: 20, priceMax: 40, free: false, audience: [], categories: ["Banko"], indoor: true, url: "https://aarhusguiden.dk/begivenheder?id=8", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("for children by its tag; a walk is not indoors; sold out; cancelled", () => {
    expect(one({ tags: ["For børn", "Natur"] })).toMatchObject({ audience: ["børn"], categories: ["Natur"] });
    expect(["Fugletur ved Planted Sø", "Vandring under stjernerne", "Naturdag på Planted", "Turnering i whist"].map((title) => one({ title }).indoor)).toEqual([null, null, null, true]);
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("fetchDay runs the real command with our key", async () => {
    const asked: [string, string | null][] = [];
    const occurrence = (id: number, over: object = {}) => ({
      entityId: id, start: `${DATE}T17:30:00+01:00`, end: `${DATE}T19:30:00+01:00`, ticketPriceRange: "60 kr.", status: null,
      event: {
        entityId: 8, title: "Planted Dinner", excerpt: null, description: "<p>A planted line.</p>", ticketUrl: null, publicAccess: true, organizer: { name: "Planted Folk" }, tags: ["Folkehus"],
        location: { name: "Folkehuset Planted", street: "Planted Gade 2", city: "Aarhus C", postalCode: "8000", coordinates: [56.15, 10.21] }, ...over,
      },
    });
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push([String(input instanceof Request ? input.url : input), new Headers(init?.headers).get("x-api-key")]);
      return Response.json({ "hydra:totalItems": 2, "hydra:member": [occurrence(1), occurrence(2, { publicAccess: false })] });
    }) as unknown as typeof fetch;
    const r = await fetchDay("detskeriaarhus", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(asked).toEqual([["https://api.detskeriaarhus.dk/api/v2/occurrences?start%5Bbetween%5D=2030-12-15T21%3A59%3A59Z..2030-12-16T23%3A00%3A00Z&itemsPerPage=50&page=1", "planted-key"]]);
    expect(r.items).toMatchObject([{ id: "detskeriaarhus:1", title: "Planted Dinner", time: "17:30", endTime: "19:30", venue: "Folkehuset Planted", area: "aarhus", priceMin: 60, free: false, categories: [] }]);
  });
});
