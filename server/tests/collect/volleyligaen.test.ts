/** Top volleyball: the home matches of ASV Elite and Amager Volley, from the league's own site, volleyligaen.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import SVENDBORG from "../../cities/svendborg";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { placed } from "../../src/places";
import { areaOf } from "../../src/places/areas";
import { timing } from "../../../skills/volleyligaen/cli/src/lib/events";

timing.pauseMs = 0;
// the programme names no year
const DATE = new Date(Date.now() + 30 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const [Y, M, D] = DATE.split("-");
const stateRoot = mkdtempSync(join(tmpdir(), "collect-volleyligaen-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));

describe("volleyligaen", () => {
  test("is a source of Copenhagen and Aarhus, before the calendars", () => {
    for (const city of [KBH, AARHUS]) expect(sourcesOf(city).indexOf("volleyligaen")).toBeLessThan(sourcesOf(city).indexOf("kultunaut"));
    expect(sourcesOf(SVENDBORG)).not.toContain("volleyligaen");
  });

  test("a match, linked to its own page; only the asked day", () => {
    const row = (over: Record<string, unknown> = {}) => ({
      id: "1", title: "ASV Elite – Planted VK (herrer)", date: DATE, time: "14:30", endTime: null, venue: "Århus Gl. Stadionhal", address: "Stadion Allé 70, 8000 Aarhus C", area: "aarhus", priceDKK: null, free: null,
      priceText: null, soldOut: null, cancelled: false, url: "https://volleyligaen.dk/kampe/a/", ticketUrl: null, description: "Volleyball for mænd: Volleyligaen Herrer", ...over,
    });
    expect(itemsOf("volleyligaen", { events: [row(), row({ id: "2", date: "2020-01-01" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "volleyligaen:1", kind: "event", title: "ASV Elite – Planted VK (herrer)", date: DATE, time: "14:30", venue: "Århus Gl. Stadionhal", address: "Stadion Allé 70, 8000 Aarhus C", area: "aarhus",
        priceText: null, priceMin: null, free: null, categories: ["Volleyball"], indoor: true, url: "https://volleyligaen.dk/kampe/a/",
      }),
    ]);
  });

  test("fetchDay runs the real command for each city, and each club's hall is on its map", async () => {
    const match = (slug: string, home: string) => `<tr class="match" onclick="window.location.href='https://volleyligaen.dk/kampe/${slug}/'"><td class="date"><span class="date_full">${D}-${M} 14:30</span></td><td><div class="name_link">${home}</div><div class="name_link">Planted VK</div></td></tr>`;
    const page = (hall: string, number: string) => `<h1>x</h1><div class="info-box">${[["Række:", "Volleyligaen Herrer"], ["Tidspunkt:", `${D}/${M}-${Y} kl. 14:30`], ["Spillested:", hall], ["Kampnummer:", number]].map(([l, v]) => `<div><p class="p1">${l}</p><p class="p2">${v}</p></div>`).join("")}</div>`;
    const fake = (async (input: RequestInfo | URL) => {
      const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
      const body =
        path === "/kampe/a/" ? page("Århus Gl. Stadionhal<br>Stadion Alle 70<br>8000 Århus C<br>Danmark", "1")
        : path === "/kampe/k/" ? page("Sundbyhal 1<br>Englandsvej 61<br>2300 København S<br>Danmark", "2")
        : `<select>${["Amager Volley", "ASV Elite"].map((c, i) => `<option value="?status=kommende&amp;club_id=${i}">${c}</option>`).join("")}</select><table class="kampprogram"><tr><td colspan="3">Volleyligaen Herrer</td></tr>${path.startsWith("/herrer") ? match("a", "ASV Elite") + match("k", "Amager Volley") : ""}</table>`;
      return new Response(`<!doctype html><html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    for (const [city, id, title] of [[AARHUS, "volleyligaen:1", "ASV Elite – Planted VK (herrer)"], [KBH, "volleyligaen:2", "Amager Volley – Planted VK (herrer)"]] as const) {
      const r = await fetchDay("volleyligaen", DATE, { city, deps: { fetch: fake, stateRoot, retryDelays: [] } });
      expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
      expect(placed(city, r.items as any, new Map()).map((i) => [i.id, i.title, i.time, areaOf(city, i.point!) !== null])).toEqual([[id, title, "14:30", true]]);
    }
  });
});
