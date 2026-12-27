import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getCalendarPage from "../operations/getCalendarPage";
import getPage from "../operations/getPage";
import getProgramme from "../operations/getProgramme";
import { aboutOf, isRealDate, PAGES, programmesOf, rowsOf, timing, type Day } from "../lib/events";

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
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.null(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What the Buddhist centre Øsal Ling at Fredensgade 39C in Aarhus holds for everyone on a day or period, soonest first, from its half-year programme: Monday meditation, the open temple and book café on Fridays, evenings and days of teaching, talks on film and silent days, each with start and end; its festivals, its general meeting and the recovery fellowship that meets there are left out",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also what the programme marks as cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most rows to return (default 40)"),
  }),
  uses: [getCalendarPage, getProgramme, getPage],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const { links } = await call(getCalendarPage, {});
    const days = new Map<string, Day>();
    for (const file of programmesOf(links)) {
      await Bun.sleep(timing.pauseMs);
      for (const day of await call(getProgramme, { file })) days.set(day.date, day);
    }
    const known = [...days.keys()].sort();

    let unreadable = 0;
    const found = known
      .filter((date) => date >= from && date <= to)
      .flatMap((date) => {
        const got = rowsOf(days.get(date)!);
        unreadable += got.unreadable;
        return got.rows;
      })
      .filter((e) => args.includeCancelled || !e.cancelled)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const events = found.slice(0, args.limit);

    // The programme has names and hours only: a weekly evening's own page has its text and price.
    for (const { page, title } of PAGES) {
      if (!events.some((e) => title.test(e.title))) continue;
      await Bun.sleep(timing.pauseMs);
      try {
        const about = aboutOf((await call(getPage, { page })).lines);
        for (const e of events) if (title.test(e.title)) Object.assign(e, about);
      } catch (e) {
        // A page that is gone costs its text alone: the programme says that the evening is on.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        note(e.message);
      }
    }

    return {
      source: "Øsal Ling (osalling.dk)",
      // A date outside the programme is not known to be empty.
      complete: from >= now && from >= known[0]! && to <= known.at(-1)! && unreadable === 0 && found.length <= args.limit,
      unreadable,
      events,
    };
  },
});
