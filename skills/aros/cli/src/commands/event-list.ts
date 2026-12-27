import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getEvent from "../operations/getEvent";
import listEvents from "../operations/listEvents";
import { isRealDate, showingOf, timing, toRow, type Page, type Row, type Showing } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  categories: z.array(z.string()),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  room: z.string().nullable(),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  ageFrom: z.number().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What is on at the art museum ARoS (Aros Allé 2, Aarhus C) on a day or period, soonest first: guided tours (Sunday, evening, for children, for parents on leave), yoga, mindfulness and music in James Turrell's dome As Seen Below, talks, workshops, openings and the open workshop for children in the school holidays, each showing with start, end, room, price and text; not the exhibitions, nor what is only for those with an annual pass",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also events whose title says they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listEvents, getEvent],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const from = args.from ?? today();
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const started = Date.now();
    const { events } = await call(listEvents, { from, to });
    const read = events.map(showingOf);
    let unreadable = read.filter((s) => s === null).length;
    const showings = read
      .filter((s): s is Showing => s !== null && s.date >= from && s.date <= to && (args.includeCancelled || !s.cancelled))
      .sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));

    // The price and the text are only on an event's page. The days of one event have a page each, all alike but for the
    // date, so one is read for each title.
    const pages = new Map<string, { of: string; page: Page | null }>();
    let drift: Failure | null = null;
    let cut = false;
    const rows: Row[] = [];
    for (const showing of showings) {
      const { id, title } = showing;
      if (!pages.has(title)) {
        if (Date.now() - started >= timing.maxMs) {
          cut = true;
          continue;
        }
        await Bun.sleep(timing.pauseMs);
        try {
          pages.set(title, { of: id, page: await call(getEvent, { slug: id }) });
        } catch (e) {
          // One odd page is an unreadable event; Drift is when none can be read.
          if (!(e instanceof Failure) || e.kind !== "drift") throw e;
          drift ??= e;
          pages.set(title, { of: id, page: null });
        }
      }
      const { of, page } = pages.get(title)!;
      const found = page && toRow(showing, page, of === id);
      if (found) rows.push(found);
      else if (!page) unreadable++;
    }
    if (drift && [...pages.values()].every((p) => p.page === null)) throw drift;
    return {
      source: "ARoS Aarhus Kunstmuseum (aros.dk)",
      total: rows.length,
      // The calendar keeps the days that have been, so today's are whole too.
      complete: !cut && unreadable === 0 && rows.length <= args.limit,
      unreadable,
      events: rows.slice(0, args.limit),
    };
  },
});
