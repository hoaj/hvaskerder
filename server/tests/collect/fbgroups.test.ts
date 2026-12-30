/** Events read from public Facebook groups' posts by the fbgroups skill. Values are planted. */
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";

const DATE = "2030-12-22";
const row = (over: Record<string, unknown> = {}) => ({
  id: `p1-0-${DATE}`, title: "Fællestræning: 16 km", date: DATE, time: "09:00", endTime: null, venue: "Planted Stadion", address: "Plantevej 7, 2100 København Ø", area: "kbh", priceDKK: null, priceText: null, free: null,
  soldOut: null, cancelled: false, url: "https://www.facebook.com/groups/planted/posts/1/", group: "Planted Club", categories: ["Løb"], outdoors: true, ticketUrl: null, description: "A planted run.", ...over,
});

describe("fbgroups", () => {
  test("is a source of Copenhagen, after the calendars and before MATO", () => {
    const all = sourcesOf(KBH);
    expect(all.indexOf("fbgroups")).toBe(all.indexOf("mato") - 1);
  });

  test("a group's run at its place, of the group's kinds and outdoors, linking to the post; only the asked day", () => {
    expect(itemsOf("fbgroups", { events: [row(), row({ date: "2030-12-29" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: `fbgroups:p1-0-${DATE}`, title: "Fællestræning: 16 km", time: "09:00", venue: "Planted Stadion", address: "Plantevej 7, 2100 København Ø", free: null, categories: ["Løb"], indoor: false,
        url: "https://www.facebook.com/groups/planted/posts/1/", extra: { description: "A planted run.", onSale: null },
      }),
    ]);
  });

  test("a group of no one kind: no categories, indoors unknown; cancelled stays marked", () => {
    expect(itemsOf("fbgroups", { events: [row({ categories: [], outdoors: false, cancelled: true })] }, DATE)).toEqual([
      expect.objectContaining({ categories: [], indoor: null, extra: { description: "A planted run.", onSale: null, cancelled: true } }),
    ]);
  });

  test("fetchDay runs the real command on the program's posts and the model's answer, and maps its rows", async () => {
    const dir = mkdtempSync(join(tmpdir(), "collect-fbgroups-test-"));
    const saved = { ...process.env };
    const model = Bun.serve({ port: 0, fetch: () => Response.json({ choices: [{ message: { content: JSON.stringify({ events: [{ title: "Søndagsløb", dates: [DATE], dateWords: "på søndag", time: "09:00", venue: "Østerbro Stadion", cancelled: false }] }) } }] }) });
    try {
      const post = { legacyId: "333", url: "https://www.facebook.com/groups/planted/posts/333/", time: "2030-12-18T07:10:00.000Z", text: "Kom med på søndag kl. 9.00 fra Østerbro Stadion." };
      writeFileSync(join(dir, "answer"), JSON.stringify({ group: {}, posts: [post], reachedSince: true }));
      const bin = join(dir, "bin");
      writeFileSync(bin, `#!/bin/sh\ncat ${join(dir, "answer")}\n`);
      chmodSync(bin, 0o755);
      // the command reads process.env, as on the server
      Object.assign(process.env, { FACEBOOK_GROUPS_BIN: bin, LLM_API_KEY: "planted", LLM_BASE_URL: String(model.url).replace(/\/$/, "") });
      // the skill keeps its readings under DATA_DIR, as on the server: a fresh one, so the planted program is run
      process.env.DATA_DIR = dir;
      const r = await fetchDay("fbgroups", DATE, { deps: { stateRoot: dir } });
      expect(r.errors).toEqual([]);
      expect(r).toMatchObject({ calls: 1, complete: true });
      expect(r.items).toMatchObject([{ id: `fbgroups:333-0-${DATE}`, title: "Søndagsløb", time: "09:00", venue: "Østerbro Stadion", address: "Gunnar Nu Hansens Plads 7, 2100 København Ø", categories: ["Løb"], indoor: false }]);
    } finally {
      process.env = saved;
      model.stop(true);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
