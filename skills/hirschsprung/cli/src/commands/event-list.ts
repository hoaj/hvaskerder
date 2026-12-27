import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getEvent from "../operations/getEvent";
import listEvents from "../operations/listEvents";
import { isCancelled, isForMembers, isRealDate, matches, slugOf, timing, toRow, whenOf, type Entry, type Page, type Row, type When } from "../lib/events";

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
    "What Den Hirschsprungske Samling, the museum of Danish Golden Age and Skagen painting in Østre Anlæg in Copenhagen, holds on a day or period, soonest first: the guided tour most Sundays, talks, creative workshops and the late openings Hirschsprung LATE, each date a row with its hours, price and text; no exhibitions",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title or the kind (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also events the site marks as cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listEvents, getEvent],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    let unreadable = 0;
    const found: { entry: Entry; slug: string; when: When }[] = [];
    for (const entry of (await call(listEvents, {})).events) {
      const [when, slug] = [whenOf(entry.when), slugOf(entry.url)];
      if (!when || !slug) unreadable++;
      else if (when.date >= from && when.date <= to && (args.includeCancelled || !isCancelled(entry)) && matches(entry, args.query)) found.push({ entry, slug, when });
    }
    found.sort((a, b) => `${a.when.date} ${a.when.time ?? ""}`.localeCompare(`${b.when.date} ${b.when.time ?? ""}`));

    // One page per event, which all its dates share: only there are the price and the text.
    const events: Row[] = [];
    const pages = new Map<string, Page | null>();
    let drift: Failure | null = null;
    for (const { entry, slug, when } of found.slice(0, args.limit)) {
      if (!pages.has(slug)) {
        await Bun.sleep(timing.pauseMs);
        try {
          pages.set(slug, await call(getEvent, { slug }));
        } catch (e) {
          // One odd page is an unreadable event; Drift is when none can be read.
          if (!(e instanceof Failure) || e.kind !== "drift") throw e;
          drift ??= e;
          pages.set(slug, null);
        }
      }
      const page = pages.get(slug)!;
      if (!page) unreadable++;
      else if (!isForMembers(page)) events.push(toRow(entry, when, page));
    }
    if (drift && [...pages.values()].every((p) => p === null)) throw drift;
    note(`${1 + pages.size} requests`);
    return {
      source: "Den Hirschsprungske Samling (hirschsprung.dk)",
      events,
      total: found.length,
      // Today's may already stand among what has been.
      complete: from > now && unreadable === 0 && found.length <= args.limit,
      unreadable,
    };
  },
});
