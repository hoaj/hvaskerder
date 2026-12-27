import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import listTastings from "../operations/listTastings";
import { LISTS, isRealDate, selectEvents } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1).nullable(),
  address: z.string().min(1).nullable(),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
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
    "The wine tastings of the wine shop Kjær & Sommerfeldt in Copenhagen (Gl. Mønt 4), or in Aarhus (Skovvejen 2A) with --city, on a day or period, soonest first: Champagne, Burgundy, Riesling, beginners' evenings (Grundskole i vin) and its wine festival, each with start, end, place, price and whether it is sold out; not its WSET courses",
  args: z.object({
    from: isoDate.optional().describe("first date a tasting is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a tasting is on, YYYY-MM-DD (default: the same as --from)"),
    city: z.enum(citiesOf(LISTS)).default("kbh").describe(CITY_HELP),
    includeCancelled: z.boolean().default(false).describe("also tastings whose title says they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most tastings to return (default 40)"),
  }),
  uses: [listTastings],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const { cards } = await call(listTastings, LISTS[args.city]!);
    return selectEvents(cards, { today: now, from, to, includeCancelled: args.includeCancelled, city: args.city, limit: args.limit });
  },
});
