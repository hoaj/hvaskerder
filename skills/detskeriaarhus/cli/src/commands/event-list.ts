import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import listOccurrences, { PAGE } from "../operations/listOccurrences";
import { clock, isRealDate, leftOut, timing, toRow, type Occurrence, type Row } from "../lib/events";
import { apiKey, refused } from "../lib/key";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().nullable(),
  address: z.string().nullable(),
  point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  area: z.literal("aarhus"),
  organiser: z.string().nullable(),
  tags: z.array(z.string()),
  priceMinDKK: z.number().nullable(),
  priceMaxDKK: z.number().nullable(),
  priceText: z.string().nullable(),
  free: z.boolean().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "Events in Aarhus on a day or period, soonest first, from Aarhus Kommune's event database «Det sker i Aarhus», which AarhusGuiden and the municipality's Folkehuse show: communal dinners, bingo, song, talks and repair cafés in the Folkehuse, the libraries, concerts, theatre, guided walks, entered by some 500 organisers, each with start, end, place, price and text; not exhibitions, courses, nor what is not open to all. Needs an API key of your own in DETSKERIAARHUS_API_KEY",
  args: z.object({
    from: isoDate.optional().describe("first date an event starts on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event starts on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title, the place or the text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also events that say they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listOccurrences],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const from = args.from ?? today();
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    apiKey();

    // By id: what starts at the same time has no fixed order, so a page may repeat one and lose another.
    const all = new Map<number, Occurrence>();
    let total = 0;
    for (let page = 1; ; page++) {
      if (page > 1) await Bun.sleep(timing.pauseMs);
      const r = await call(listOccurrences, { from, to, page }).catch((e) => {
        if (e instanceof Failure && e.fingerprint?.split(":")[3] === "auth") refused();
        throw e;
      });
      total = r["hydra:totalItems"];
      for (const o of r["hydra:member"]) all.set(o.entityId, o);
      if (r["hydra:member"].length === 0 || page * PAGE >= total) break;
    }

    const words = fold(args.query ?? "").split(/\s+/).filter(Boolean);
    let unreadable = 0;
    const rows: Row[] = [];
    for (const o of all.values()) {
      const date = clock(o.start)?.date;
      if (date && (date < from || date > to || leftOut(o))) continue;
      const r = toRow(o);
      if (r === null) unreadable++;
      else if (r !== "outside" && (args.includeCancelled || !r.cancelled) && words.every((w) => fold(`${r.title} ${r.venue ?? ""} ${r.description ?? ""}`).includes(w))) rows.push(r);
    }
    rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
    return {
      source: "Det sker i Aarhus, Aarhus Kommune's event database (aarhusguiden.dk)",
      total: rows.length,
      complete: all.size >= total && unreadable === 0 && rows.length <= args.limit,
      unreadable,
      events: rows.slice(0, args.limit),
    };
  },
});
