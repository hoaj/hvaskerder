import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getToken from "../operations/getToken";
import listEvents from "../operations/listEvents";
import { isRealDate, selectEvents } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const seconds = (time: string, hours = 0) => String(Date.parse(`${time}Z`) / 1000 + hours * 3600);

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().nullable(),
  venue: z.string().min(1).nullable(),
  address: z.string().min(1).nullable(),
  area: z.string().min(1),
  organiser: z.string().min(1).nullable(),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().min(1).nullable(),
  ageFrom: z.number().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  facebookUrl: z.string().min(1).nullable(),
  ticketUrl: z.string().min(1).nullable(),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "Dance and get-togethers in Aarhus on a day or period, soonest first, from the calendar its dance societies share: lindy hop and swing practice evenings, Balkan and folk dance, balls, 5Rhythms, single workshops, a language exchange, each with start, end, place, organiser, the price its text states and its Facebook event",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also events marked as cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [getToken, listEvents],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const { params } = await call(getToken, {});
    // Copenhagen's day begins an hour or two before UTC's; what the calendar then gives of other days is left out below.
    const { events, cards } = await call(listEvents, { nonce: params.n, start: seconds(`${from}T00:00:00`, -2), end: seconds(`${to}T23:59:59`) });
    return selectEvents(events, cards, { today: now, from, to, includeCancelled: args.includeCancelled, limit: args.limit });
  },
});
