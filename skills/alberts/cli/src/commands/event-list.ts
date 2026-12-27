import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listShows from "../operations/listShows";
import { isRealDate, selectShows } from "../lib/events";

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
  point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().min(1).nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.null(),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "The open mic stand-up shows at Alberts, a cellar bar at Store Torv 3 in Aarhus, on a day or period, soonest first: in Danish Monday to Thursday, in English on Sundays, free, about two weeks ahead, without those in a break the page tells of",
  args: z.object({
    from: isoDate.optional().describe("first date a show is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a show is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also shows the page marks as cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most shows to return (default 40)"),
  }),
  uses: [listShows],
  output: z.object({ source: z.string().min(1), notices: z.array(z.string()), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    return selectShows(await call(listShows, {}), { today: now, from, to, includeCancelled: args.includeCancelled, limit: args.limit });
  },
});
