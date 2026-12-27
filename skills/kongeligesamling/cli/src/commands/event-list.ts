import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getEvent from "../operations/getEvent";
import listEvents from "../operations/listEvents";
import { isCancelled, isLeftOut, isRealDate, matches, ORIGIN, pageOf, spanOf, timing, toRows, type Entry, type Row, type Span } from "../lib/events";

/** The calendar has some 35 events in all at the three castles, for the next year. */
const MAX_PAGES = 60;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  type: z.string().nullable(),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.literal(true).nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What is held at the royal castles in Copenhagen, Christiansborg Slot, Amalienborgmuseet and Rosenborg Slot, on a day or period, soonest first: special tours, slow looking, talks (Kammeret), wine tastings in the royal kitchen, drawing and craft evenings, concerts and what there is for children in the holidays, each start as a row with its hours, price and whether it is sold out; no exhibitions, no daily tours and nothing for members only",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title, the kind, the castle or the short text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also events the site marks as cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most rows to return (default 40)"),
  }),
  uses: [listEvents, getEvent],
  output: z.object({
    source: z.string().min(1),
    events: z.array(row),
    undated: z.array(z.object({ title: z.string(), from: z.string(), to: z.string(), url: z.string() })),
    total: z.number(),
    complete: z.boolean(),
    unreadable: z.number(),
  }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const listed = await call(listEvents, {});
    const toRead: { entry: Entry; page: { castle: string; slug: string }; span: Span }[] = [];
    let unreadable = 0;
    for (const entry of listed) {
      if (isLeftOut(entry)) continue;
      const [page, span] = [pageOf(entry.url), spanOf(entry)];
      // with no days it may be in any period
      if (!span || (!page && span.first <= to && span.last >= from)) unreadable++;
      else if (page && span.first <= to && span.last >= from && (args.includeCancelled || !isCancelled(entry)) && matches(entry, args.query)) toRead.push({ entry, page, span });
    }

    const rows: Row[] = [];
    const undated: { title: string; from: string; to: string; url: string }[] = [];
    let drift: Failure | null = null;
    let read = 0;
    // One page per event of the period: only there are the days of a series, the hours and the price.
    for (const { entry, page, span } of toRead.slice(0, MAX_PAGES)) {
      await Bun.sleep(timing.pauseMs);
      try {
        const got = toRows(entry, span, await call(getEvent, page));
        read++;
        if (got === null) unreadable++;
        else if (got === "undated") undated.push({ title: entry.name.trim(), from: span.first, to: span.last, url: `${ORIGIN}${entry.url}` });
        else if (got !== "out") rows.push(...got.filter((r) => r.date >= from && r.date <= to && (args.includeCancelled || !r.cancelled)));
      } catch (e) {
        // One odd page is an unreadable event; Drift is when none can be read.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        drift ??= e;
        unreadable++;
      }
    }
    if (drift && read === 0) throw drift;
    note(`${1 + Math.min(toRead.length, MAX_PAGES)} requests`);
    rows.sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`));
    return {
      source: "Den Kongelige Samling (denkongeligesamling.dk)",
      events: rows.slice(0, args.limit),
      undated,
      total: rows.length,
      // The calendar drops what is over, so today's may be gone; an empty one is no programme.
      complete: from > now && unreadable === 0 && listed.length > 0 && toRead.length <= MAX_PAGES && rows.length <= args.limit,
      unreadable,
    };
  },
});
