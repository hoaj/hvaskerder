/** Public saunagus at Sauna House in Nordhavn, from its schedule at Flexybox. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-flexybox-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "saunahouse-p1", title: "Relax saunagus", date: DATE, time: "18:00", endTime: "19:00", venue: "Sauna House", address: "Dunkerquegade 31, 2150 Nordhavn", area: "kbh",
  priceDKK: 265, free: false, priceText: "265 kr.", soldOut: null, cancelled: false, url: "https://saunahouse.dk/saunagus", ticketUrl: "https://store.flexybox.com/planted", description: null, ...over,
});

describe("flexybox", () => {
  test("is a source", () => expect(SOURCES).toContain("flexybox"));

  test("a saunagus with its price, indoors; another sauna session is Sauna; only the asked day; sold out and cancelled", () => {
    const rows = [row(), row({ id: "p2", date: "2030-12-21" }), row({ id: "p3", title: "Sauna Stretch & Flow" }), row({ id: "p4", title: "Nytårsgus", soldOut: true }), row({ id: "p5", cancelled: true })];
    expect(itemsOf("flexybox", { events: rows }, DATE)).toEqual([
      expect.objectContaining({
        id: "flexybox:saunahouse-p1", source: "flexybox", title: "Relax saunagus", date: DATE, time: "18:00", endTime: "19:00", venue: "Sauna House",
        address: "Dunkerquegade 31, 2150 Nordhavn", priceText: "265 kr.", priceMin: 265, priceMax: 265, free: false, categories: ["Saunagus"], indoor: true,
        url: "https://saunahouse.dk/saunagus", extra: { onSale: null },
      }),
      expect.objectContaining({ id: "flexybox:p3", categories: ["Sauna"] }),
      expect.objectContaining({ id: "flexybox:p4", categories: ["Saunagus"], extra: expect.objectContaining({ onSale: false }) }),
      expect.objectContaining({ id: "flexybox:p5", extra: expect.objectContaining({ cancelled: true }) }),
    ]);
  });

  test("fetchDay runs the real command and maps its rows", async () => {
    const cls = (id: string, start: string, over: Record<string, unknown> = {}) => ({
      Id: id, ClassTypeName: "Hot saunagus", ClassTypeDescription: null, StartTime: start, EndTime: start.replace("T18", "T19"), MemberCount: 24, MemberMax: 24,
      LocationName: "Sauna House Nordhavn, Sauna 3", IsCanceled: false, IsBlocked: false, DepartmentId: "82c2fb25-fdc7-4479-990a-415212eb0fc4", ProductPrice: 265,
      StoreUrl: `https://store.flexybox.com/app/saunahouse/class-bookings?classId=${id}`, ...over,
    });
    const asked: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      asked.push(String(input instanceof Request ? input.url : input));
      return Response.json({ Classes: [cls("p1", `${DATE}T18:00:00`), cls("p2", "2030-12-21T18:00:00"), cls("p3", `${DATE}T18:00:00`, { ClassTypeName: "Privat event", IsBlocked: true, ProductPrice: 6000 })] });
    }) as unknown as typeof fetch;
    const r = await fetchDay("flexybox", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(asked).toEqual([`https://flexybox-proxy.azurewebsites.net/api/Local/saunahouse/v1/classes?StartTime=${DATE}T00%3A00%3A00&EndTime=${DATE}T23%3A59%3A59`]);
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(r.items).toMatchObject([{ id: "flexybox:saunahouse-p1", title: "Hot saunagus", time: "18:00", endTime: "19:00", priceMin: 265, categories: ["Saunagus"], extra: { onSale: false } }]);
  });
});
