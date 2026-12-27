import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import listClasses from "../operations/listClasses";
import { STUDIOS, isRealDate, selectEvents, type StudioAnswer } from "../lib/events";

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
  area: z.string().min(1),
  priceDKK: z.number().positive(),
  free: z.boolean(),
  priceText: z.string().min(1),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "Saunagus with a single ticket in Copenhagen on a day or period, soonest first, from the Flexybox booking of Sauna House (Nordhavn), or in Aarhus with --city (its house at Aarhus Ø, which opens in early 2027): each session with start, end, the ticket price and whether it is sold out; not private events or what only members can book",
  args: z.object({
    from: isoDate.optional().describe("first date a session is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a session is on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title or the text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also sessions the studio has cancelled"),
    city: z.enum(citiesOf(STUDIOS)).default("kbh").describe(CITY_HELP),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most sessions to return (default 40)"),
  }),
  uses: [listClasses],
  output: z.object({ events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const answers: StudioAnswer[] = [];
    for (const studio of STUDIOS[args.city]!) {
      const { Classes } = await call(listClasses, { tenant: studio.tenant, StartTime: `${from}T00:00:00`, EndTime: `${to}T23:59:59` });
      answers.push({ studio, classes: Classes });
    }
    return selectEvents(answers, { today: now, from, to, query: args.query, includeCancelled: args.includeCancelled, city: args.city, limit: args.limit });
  },
});
