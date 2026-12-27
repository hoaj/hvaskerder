import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import listEvents from "../operations/listEvents";
import listProgramme from "../operations/listProgramme";
import { answer, CINEMAS, isRealDate, selectEvents, today, type Row } from "../lib/events";
import { showingsOf, timing } from "../lib/programme";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1).nullable(),
  group: z.string().min(1).nullable(),
  special: z.boolean(),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.null(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.literal(true).nullable(),
  priceText: z.string().min(1).nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "The showings of the cinema Park Bio in Copenhagen (Østerbrogade 79, Østerbro) on a day or period, soonest first: its whole programme that anyone can buy a ticket to, children's films, classics and previews too, each showing with its date, start, line of text and ticket link; or with --city aarhus the events page of the cinema Øst for Paradis (Paradisgade 9C, Aarhus C): premieres and previews with a drink, films with a talk or the director, Cinemateket's films, opera on the screen, Tænkepauser lectures, author talks, albums played in the dark and free films for children; `special` is false for a film with nothing beside it",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    city: z.enum(citiesOf(CINEMAS)).default("kbh").describe(CITY_HELP),
    includeCancelled: z.boolean().default(false).describe("also those the page marks as cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listProgramme, listEvents],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const sel = { today: now, from, to, includeCancelled: args.includeCancelled, limit: args.limit };
    if (args.city === "aarhus") return selectEvents((await call(listEvents, {})).films, sel);

    // Park Bio has a page a day. Each has the list of the days with a showing: only those are read.
    const first = from < now ? now : from;
    const page = await call(listProgramme, { date: first });
    const rows: Row[] = [];
    let unreadable = 0;
    for (const date of [...new Set(page.days)].sort().filter((d) => from <= d && d <= to)) {
      if (date !== first) await Bun.sleep(timing.pauseMs);
      const day = date === first ? page : await call(listProgramme, { date });
      // another day's page than the asked one
      const found = day.day === date ? showingsOf(day) : { rows: [], unreadable: 1 };
      rows.push(...found.rows);
      unreadable += found.unreadable;
      // enough to know that there are more
      if (rows.length > args.limit) break;
    }
    return answer("kbh", { rows, unreadable, any: page.days.length > 0 }, sel);
  },
});
