import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getEvent from "../operations/getEvent";
import listEvents from "../operations/listEvents";
import { aboutOf, ignoredPeriod, isLeftOut, isRealDate, MAX_PAGES, rowOf, timing, type Item, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  categories: z.array(z.string()),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.boolean(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What is on at Dokk1, Aarhus's main library and culture house on the harbour, on a day or period, soonest first, from its own calendar: talks, concerts, films, readings for children, workshops, book and game clubs and help with phones and computers, each with start, end, price and ticket link; its exhibitions and what is for daycares and school classes are left out",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also what the calendar marks as cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most rows to return (default 40)"),
  }),
  uses: [listEvents, getEvent],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const items: Item[] = [];
    let page = 0;
    let lastPage = false;
    let ignored = false;
    for (; page < MAX_PAGES; page++) {
      if (page > 0) await Bun.sleep(timing.pauseMs);
      const got = await call(listEvents, { from, to, page: page > 0 ? String(page) : undefined });
      if (page === 0 && ignoredPeriod(got.items, from, to)) {
        ignored = true;
        break;
      }
      items.push(...got.items);
      if (!got.next) {
        lastPage = true;
        break;
      }
    }

    let unreadable = 0;
    const seen = new Set<string>();
    const found = items
      .filter((i) => !isLeftOut(i))
      .flatMap((i): Row[] => {
        if (seen.has(i.id)) return [];
        seen.add(i.id);
        const r = rowOf(i);
        if (!r) unreadable++;
        return r ? [r] : [];
      })
      .filter((r) => r.date >= from && r.date <= to && (args.includeCancelled || !r.cancelled))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const events = found.slice(0, args.limit);

    // An event's own page, once for all its dates, has its price, its ticket link and its whole text.
    for (const url of new Set(events.map((e) => e.url))) {
      const slug = /^https:\/\/dokk1\.dk\/det-sker\/([^/?#]+)$/.exec(url)?.[1];
      if (!slug) continue;
      await Bun.sleep(timing.pauseMs);
      try {
        const page = await call(getEvent, { slug });
        const { description, ...about } = aboutOf(page.about, page.text);
        for (const e of events) if (e.url === url) Object.assign(e, about, { soldOut: e.soldOut || about.soldOut }, description ? { description } : {});
      } catch (e) {
        // A page that is gone costs its price and text alone: the list says that the event is on.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        note(e.message);
      }
    }

    return {
      source: "Dokk1 (dokk1.dk)",
      // Today may have lost what has begun; a period the site did not filter is not known to be empty.
      complete: from > now && lastPage && !ignored && unreadable === 0 && found.length <= args.limit,
      unreadable,
      events,
    };
  },
});
