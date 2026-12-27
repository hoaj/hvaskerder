import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import getWidget from "../operations/getWidget";
import listCalendar from "../operations/listCalendar";
import listProducts from "../operations/listProducts";
import listSessions from "../operations/listSessions";
import { SHOPS, isRealDate, isSession, selectEvents, timing, toRows, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
/** Each day with a session costs a request. */
const MAX_DAYS = 31;

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().positive().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "Saunagus with a single ticket in Copenhagen on a day or period, soonest first, from the BookSpot booking of the sauna ship Havgus (Holmen), or in another city with --city (Aarhus: Surf Agency at the marina, also its run with sauna, full moon ceremony and gus master course): each session with start, end and the ticket price; not private events, hire or plain sauna time",
  args: z.object({
    from: isoDate.optional().describe("first date a session is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe(`last date a session is on, YYYY-MM-DD (default: the same as --from; at most ${MAX_DAYS} days in all)`),
    query: z.string().optional().describe("words that must all be in the title or the text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also cancelled sessions (the booking lists none, so this changes nothing)"),
    city: z.enum(citiesOf(SHOPS)).default("kbh").describe(CITY_HELP),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most sessions to return (default 40)"),
  }),
  uses: [getWidget, listCalendar, listProducts, listSessions],
  output: z.object({ events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    if (Date.parse(to) - Date.parse(from) >= MAX_DAYS * 86_400_000) inputFailure(`A period is at most ${MAX_DAYS} days.`);
    const pause = () => Bun.sleep(timing.pauseMs);
    const rows: Row[] = [];
    let unreadable = 0;
    for (const shop of SHOPS[args.city]!) {
      const { key } = (await call(getWidget, { id: shop.widget })).data;
      await pause();
      const days = Object.entries((await call(listCalendar, { key, fromDate: from, toDate: to })).data).filter(([date]) => date >= from && date <= to);
      if (days.length === 0) continue;
      await pause();
      const products = new Map((await call(listProducts, { key, addon: "0" })).map((p) => [p.id, p]));
      for (const [date, { products: ids }] of days) {
        // One the shop's list lacks cannot be named.
        unreadable += ids.filter((id) => !products.has(id)).length;
        const wanted = ids.filter((id) => products.has(id) && isSession(shop, products.get(id)!));
        if (wanted.length === 0) continue;
        await pause();
        const read = toRows(shop, args.city, date, products, (await call(listSessions, { date, key, products: wanted })).data);
        rows.push(...read.rows);
        unreadable += read.unreadable;
      }
    }
    return selectEvents(rows, unreadable, { today: now, from, query: args.query, city: args.city, limit: args.limit });
  },
});
