import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getFrontPage from "../operations/getFrontPage";
import listCalendar from "../operations/listCalendar";
import { isExcepted, isOpenFriday, isRealDate, momentOf, toRow, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1).nullable(),
  endTime: z.string().min(1).nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1).nullable(),
  description: z.string().min(1),
});

export default defineCommand({
  name: "event list",
  summary:
    "The open Fridays of Aarhus Klatreklub (Karen Blixens Boulevard 27E, Brabrand) on a day or period, soonest first: an afternoon when anyone may climb and boulder without being a member, with start, end, price and what the club says about children and equipment",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also what is called off (the calendar drops it, so this changes nothing)"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most open Fridays to return (default 40)"),
  }),
  uses: [listCalendar, getFrontPage],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const entries = await call(listCalendar, { from, to });
    const fridays = entries.filter(isOpenFriday);
    const closed = new Set(entries.filter((e) => e.isClosingDay).map((e) => momentOf(e.start)?.date));
    // The front page says who may come and which days are off, so without it there is nothing to say of a Friday.
    const rows: Row[] = [];
    let unreadable = 0;
    if (fridays.length > 0) {
      const { open } = await call(getFrontPage, {});
      for (const entry of fridays) {
        const r = toRow(entry, open);
        if (!r) unreadable++;
        else if (r.date >= from && r.date <= to && !closed.has(r.date) && !isExcepted(open, r.date)) rows.push(r);
      }
    }
    rows.sort((a, b) => a.date.localeCompare(b.date));
    return {
      source: "Aarhus Klatreklub (aarhusklatreklub.dk)",
      // The calendar keeps what has begun, so today's stay.
      complete: from >= now && unreadable === 0 && rows.length <= args.limit,
      unreadable,
      events: rows.slice(0, args.limit),
    };
  },
});
