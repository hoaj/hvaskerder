import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { stateDir } from "../runtime/session";
import site from "../site";
import { calendarEvents, search, show, type Event, type Page } from "../lib/luma";
import { LISTS, MAX_PAGES, candidates, copenhagen, isRealDate, matches, membersOnly, withDetail, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().nullable(),
  point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  categories: z.array(z.string()),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "Events on Luma in Copenhagen and Frederiksberg on a day or period, soonest first: Luma's search near Copenhagen (meetups, talks, social runs, quizzes, parties) and the calendars of Kani bakery (Kani Runners on Tuesday mornings), Dear World (runs, quizzes, bar nights), Zoku Copenhagen and Film Society Denmark (Kino Klub at Park Bio); each event with start, end, place, price, text and its Luma page; not online events, nor ones only for members",
  args: z.object({
    from: isoDate.optional().describe("first date an event starts on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event starts on, YYYY-MM-DD (default: the same as --from)"),
    city: z.enum(citiesOf(LISTS)).default("kbh").describe(CITY_HELP),
    query: z.string().optional().describe("words that must all be in the title or the text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also events whose title says they are cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [],
  output: z.object({ events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const home = stateDir(site, process.env);
    const env = process.env;

    const events: Event[] = [];
    let stopped = false;
    // Each list is soonest first: read pages until the period is passed or the list ends.
    const read = async (next: (cursor: string[]) => Promise<Page>) => {
      let cursor: string | null = null;
      for (let n = 0; n < MAX_PAGES; n++) {
        const page = await next(cursor ? ["--cursor", cursor] : []);
        events.push(...page.events);
        const last = copenhagen(page.events.at(-1)?.startUtc);
        if (!page.nextCursor || (last && last.date > to)) return;
        cursor = page.nextCursor;
      }
      stopped = true;
    };
    const { city, calendars } = LISTS[args.city]!;
    await read((cursor) => search(["--city", city, "--from", from, "--to", to, ...cursor], home, env));
    for (const cal of calendars) await read((cursor) => calendarEvents(["--id", cal.id, ...cursor], home, env));

    const { rows, unreadable } = candidates(events, { today: now, from, to, city: args.city, includeCancelled: args.includeCancelled });
    // One call per event for its text and its tickets, only for the period's events, and no more than the limit needs.
    const out: Row[] = [];
    let checked = 0;
    for (const r of rows) {
      if (out.length === args.limit) break;
      checked++;
      const detail = await show(r.id, home, env);
      if (membersOnly(detail)) continue;
      const full = withDetail(r, detail);
      if (matches(full, args.query)) out.push(full);
    }
    const unchecked = rows.length - checked;
    return {
      source: "Luma (luma.com)",
      total: out.length + unchecked,
      // The lists hold coming events and drop one once it is over, so a period with today in it may lack some.
      complete: from > now && unreadable === 0 && !stopped && unchecked === 0,
      unreadable,
      events: out,
    };
  },
});
