import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getActivity from "../operations/getActivity";
import getCalendar from "../operations/getCalendar";
import { isOn, isReadable, isRealDate, nextDay, pageOf, PLACES, timing, toRow, type Entry, type PlaceCity, type Row } from "../lib/events";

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
  ticketUrl: z.string().nullable(),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "The activities of the bar and kiosk Tanken in Copenhagen (Tanken i Guldbergsgade, Ahornsgade 24), or in Aarhus (Tanken i Graven, Graven 26) with --city, on a day or period, soonest first: its weekly pub quiz and its weekly 5 km run (Tanken Runners), each with start, end and text",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    city: z.enum(citiesOf(PLACES)).default("kbh").describe(CITY_HELP),
    includeCancelled: z.boolean().default(false).describe("also activities whose title says they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most activities to return (default 40)"),
  }),
  uses: [getCalendar, getActivity],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const city = args.city as PlaceCity;

    const { entries } = await call(getCalendar, {});
    const here = entries.filter((e) => e.location === PLACES[city].location);
    const readable = here.filter(isReadable);
    const unreadable = here.length - readable.length;

    // A weekly activity has no last day: one row over the limit is enough to know that there are more.
    const found: { entry: Entry; row: Row }[] = [];
    for (let date = from; date <= to && found.length <= args.limit; date = nextDay(date)) {
      const day = readable.filter((e) => isOn(e, date)).map((entry) => ({ entry, row: toRow(entry, date, city, null) }));
      found.push(...day.filter((f) => args.includeCancelled || !f.row.cancelled).sort((a, b) => a.row.time.localeCompare(b.row.time)));
    }
    const shown = found.slice(0, args.limit);

    // Each activity's page once, for its text.
    const texts = new Map<string, string | null>();
    let drift: Failure | null = null;
    for (const id of new Set(shown.map((f) => pageOf(f.entry)))) {
      if (!id) continue;
      await Bun.sleep(timing.pauseMs);
      try {
        const page = await call(getActivity, { id });
        texts.set(id, [page.intro, ...page.paragraphs].filter(Boolean).join("\n") || null);
      } catch (e) {
        // One page that is gone costs its text alone; Drift is when none can be read.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        note(e.message);
        drift ??= e;
      }
    }
    if (drift && texts.size === 0) throw drift;

    return {
      source: "Tanken (tankenkiosk.dk)",
      // The calendar holds its weekly rules, so today's stay when they have begun; it says nothing of what was on before.
      // With no activity at all, an empty calendar and one that is kept elsewhere now look the same.
      complete: from >= now && unreadable === 0 && found.length <= args.limit && entries.length > 0,
      unreadable,
      events: shown.map(({ entry, row }) => ({ ...row, description: texts.get(pageOf(entry) ?? "") ?? null })),
    };
  },
});
