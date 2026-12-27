import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listEvents from "../operations/listEvents";
import listEventPosts from "../operations/listEventPosts";
import { addDays, isClosed, isDaily, isRealDate, startOf, timing, toRow, type Entry, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
/** The days the calendar is asked for at once, as its month view does, and the most times one run asks. */
const DAYS = 42;
const MAX_CALLS = 4;

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().min(1).nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1).nullable(),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What is on at Roberta's Society, a hostel with a bar, a lobby and a small stage at Møllegade 3A in Aarhus, on a day or period, soonest first: the weekly quiz, karaoke, comedy open mic and Friday DJ, concerts, creative workshops and the big dinners, each with its start, text, price and booking link; not what the house offers every day",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also events whose title says they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listEvents, listEventPosts],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const listed: Entry[] = [];
    let start = from;
    for (let calls = 0; start <= to && calls < MAX_CALLS; calls++) {
      if (calls > 0) await Bun.sleep(timing.pauseMs);
      const end = [addDays(start, DAYS), addDays(to, 1)].sort()[0]!;
      listed.push(...(await call(listEvents, { action: "roberta_calendar_window", start, end })).data.events);
      start = end;
    }

    // Each event's text and weekdays, all in one call.
    const ids = [...new Set(listed.map((e) => e.id.split("|")[0]!))];
    if (ids.length > 0) await Bun.sleep(timing.pauseMs);
    const posts = new Map(ids.length > 0 ? (await call(listEventPosts, { include: ids.join(",") })).map((p) => [String(p.id), p]) : []);

    const rows: Row[] = [];
    let unreadable = 0;
    // by id: a night over the edge of two calls may be in both
    for (const e of new Map(listed.map((e) => [e.id, e])).values()) {
      const post = posts.get(e.id.split("|")[0]!);
      if ((post && isDaily(post)) || isClosed(e)) continue;
      const row = post ? toRow(e, post) : null;
      if (!row) {
        // An event dated outside the period says nothing about it.
        const date = startOf(e.start)?.date;
        if (!date || (date >= from && date <= to)) unreadable++;
        continue;
      }
      if (row.date < from || row.date > to || (row.cancelled && !args.includeCancelled)) continue;
      rows.push(row);
    }
    rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
    return {
      source: "Roberta's Society (robertassociety.dk)",
      total: rows.length,
      // The calendar keeps the days gone by, so today is whole too. It has the daily offers every day: with nothing at all
      // it could not be filled.
      complete: start > to && listed.length > 0 && unreadable === 0 && rows.length <= args.limit,
      unreadable,
      events: rows.slice(0, args.limit),
    };
  },
});
