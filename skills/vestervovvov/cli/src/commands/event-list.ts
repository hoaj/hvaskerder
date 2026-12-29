import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listMovies from "../operations/listMovies";
import { ORGANIZER, fold, isRealDate, rowsOf } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.null(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  priceMinDKK: z.number().nullable(),
  priceMaxDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.null(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "The film showings at Vester Vov Vov, the café cinema on Absalonsgade in Vesterbro, Copenhagen, on a day or period, soonest first: art-house and Danish films (many with English subtitles), children's films on Saturdays and special screenings, each with its time, price and the film's page",
  args: z.object({
    from: isoDate.optional().describe("first date of the showings, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date of the showings, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the film's title (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also cancelled showings (the programme marks none: a cancelled one is gone from it)"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most showings to return (default 40)"),
  }),
  uses: [listMovies],
  output: z.object({ events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const { rows, unreadable: skipped } = rowsOf(await call(listMovies, { organizerIds: ORGANIZER }));
    // A showing that could not be read leaves out only its own day, or any day when its start cannot be read.
    const unreadable = skipped.filter((d) => d === null || (d >= from && d <= to)).length;
    const words = fold(args.query ?? "").split(/\s+/).filter(Boolean);
    const due = rows
      .filter((r) => r.date >= from && r.date <= to && words.every((w) => fold(r.title).includes(w)))
      .sort((a, b) => `${a.date} ${a.time} ${a.title}`.localeCompare(`${b.date} ${b.time} ${b.title}`));
    return {
      source: "Vester Vov Vov (vestervovvov.dk)",
      total: due.length,
      // Today's showings may be gone from the programme once they have begun.
      complete: from > now && unreadable === 0 && due.length <= args.limit,
      unreadable,
      events: due.slice(0, args.limit),
    };
  },
});
