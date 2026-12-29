/**
 * Free and cheap culture events in Copenhagen from kulturKBH. An event with no hour, and none in its title or text, is left out.
 */
import { base, describe, hhmm, rowId, parsePrice, endInText, namesStart } from "../normalise";
import type { Item } from "../types";
import type { Raw, SourceDef } from "./source";

function items(raw: Raw, date: string): Item[] {
  // an exhibition's free day has no hour, and the website shows no event without one
  return (raw?.events ?? []).filter((e: Raw) => e.time || namesStart(`${e.title} ${e.description ?? ""}`)).map((e: Raw) => {
    const p = parsePrice(e.price);
    const d = e.date ?? date;
    return base({
      id: rowId("kulturkbh", d, hhmm(e.time), e.title, e.venue), source: "kulturkbh", title: e.title, date: d, time: hhmm(e.time),
      endTime: endInText(hhmm(e.time), e.description),
      // the source's own address when it gives one; else the place's text, which often holds it
      venue: e.venue?.split(",")[0] ?? null, address: e.address ?? e.venue ?? null, area: e.area ?? "kbh", priceText: e.price ?? null,
      priceMin: e.free ? 0 : p.min, priceMax: e.free ? 0 : p.max, free: e.free ?? null, categories: [e.type].filter(Boolean),
      indoor: ["film", "teater", "udstilling", "foredrag", "litteratur"].includes(e.type) ? true : null,
      url: e.url ?? null, extra: { ...describe(e.description), alsoAt: e.alsoAt ?? [] },
    });
  });
}

const source: SourceDef = {
  name: "KulturKBH",
  command: (date) => ["event", "list", "--from", date, "--to", date, "--limit", "300", "--include-outside"],
  perDate: true,
  items,
};
export default source;
