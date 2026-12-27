import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listProducts from "../operations/listProducts";
import { isRealDate, selectEvents, timing, type Product } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

/** The most the shop's API gives in one page. A quarter's tastings are about 30. */
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1).nullable(),
  area: z.string().min(1),
  priceDKK: z.number().positive().nullable(),
  free: z.literal(false).nullable(),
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
    "The tastings of the wine shop Smag Først (Jægergårdsgade 32, Aarhus) on a day or period, soonest first: wine, Champagne, port, rum, whisky, gin, blind tastings and the small Saturday afternoons (Inde i Varmen), each with start, end, price, whether it is sold out, and text",
  args: z.object({
    from: isoDate.optional().describe("first date a tasting is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a tasting is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also tastings whose name says they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most tastings to return (default 40)"),
  }),
  uses: [listProducts],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    // A tasting has its date in its name, and the shop's search looks in names: one search for each year of the period.
    const products = new Map<number, Product>();
    let truncated = false;
    let asked = 0;
    for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
      for (let page = 1; ; page++) {
        if (page > MAX_PAGES) {
          truncated = true;
          break;
        }
        if (asked++ > 0) await Bun.sleep(timing.pauseMs);
        const found = await call(listProducts, { search: String(year), per_page: String(PAGE_SIZE), page: String(page) });
        for (const p of found) products.set(p.id, p);
        if (found.length < PAGE_SIZE) break;
      }
    }
    return selectEvents([...products.values()], { today: now, from, to, includeCancelled: args.includeCancelled, limit: args.limit, truncated });
  },
});
