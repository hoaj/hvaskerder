import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getProgramme from "../operations/getProgramme";
import { fold, isRealDate, rowsOf } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().nullable(),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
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
    "The film showings at Grand Teatret, the art-house cinema on Mikkel Bryggers Gade by the City Hall Square in Copenhagen, on a day or period, soonest first: each showing with its time, the film's page and the ticket link, as far ahead as the cinema has put its programme (about ten days)",
  args: z.object({
    from: isoDate.optional().describe("first date of the showings, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date of the showings, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the film's title (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also cancelled showings (the site marks none: a cancelled one is gone from the programme)"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most showings to return (default 40)"),
  }),
  uses: [getProgramme],
  output: z.object({ events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const { films } = await call(getProgramme, {});
    const { rows, unreadable } = rowsOf(films);
    const words = fold(args.query ?? "").split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    const due = rows
      .filter((r) => r.date >= from && r.date <= to && words.every((w) => fold(r.title).includes(w)))
      .filter((r) => !seen.has(r.id) && !!seen.add(r.id))
      .sort((a, b) => `${a.date} ${a.time} ${a.title}`.localeCompare(`${b.date} ${b.time} ${b.title}`));
    return {
      source: "Grand Teatret (grandteatret.dk)",
      total: due.length,
      // Today's showings may be gone from the programme once they have begun.
      complete: from > now && unreadable === 0 && due.length <= args.limit,
      unreadable,
      events: due.slice(0, args.limit),
    };
  },
});
