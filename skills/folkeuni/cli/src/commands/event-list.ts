import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getProduct from "../operations/getProduct";
import listProducts from "../operations/listProducts";
import { AREAS, isRealDate, isStream, matches, timing, toRow, whenOf, type Product, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().nullable(),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().min(1),
  venue: z.string().nullable(),
  address: z.string().min(1),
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
    "The single lectures of Folkeuniversitetet in Copenhagen (Campus Emdrup, CBS and a few other places), or in Aarhus with --city, on a day or period, soonest first: an evening or a day on history, philosophy, literature, art, psychology, society or science, and in March its festival Århundredets Festival (Aarhus), each with start, end, hall, price, whether it is full, and its text; open to everyone; no courses of several meetings and no livestreams",
  args: z.object({
    from: isoDate.optional().describe("first date a lecture is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a lecture is on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title, the subject or the first lines of the text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also lectures the site marks as cancelled"),
    city: z.enum(citiesOf(AREAS)).default("kbh").describe(CITY_HELP),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most lectures to return (default 40)"),
  }),
  uses: [listProducts, getProduct],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const started = Date.now();

    const listed: Product[] = [];
    let total = 0;
    for (let page = 1, pages = 1; page <= pages; page++) {
      if (page > 1) await Bun.sleep(timing.pauseMs);
      const r = await call(listProducts, { areaId: AREAS[args.city]!, page });
      listed.push(...r.items);
      total = r.totalItems;
      pages = r.totalPages;
    }

    let unreadable = 0;
    const found: { product: Product; when: { date: string; time: string; endTime: string } }[] = [];
    for (const product of listed) {
      if (isStream(product)) continue;
      const when = whenOf(product);
      if (when === null) unreadable++;
      if (when === null || when === "course" || when.date < from || when.date > to) continue;
      if ((product.cancelled && !args.includeCancelled) || !matches(product, args.query)) continue;
      found.push({ product, when });
    }
    found.sort((a, b) => `${a.when.date} ${a.when.time}`.localeCompare(`${b.when.date} ${b.when.time}`));

    // The list names the town only: one request per lecture gives its hall.
    const events: Row[] = [];
    let asked = 0;
    let read = 0;
    let drift: Failure | null = null;
    for (const { product, when } of found.slice(0, args.limit)) {
      if (Date.now() - started >= timing.maxMs) break;
      await Bun.sleep(timing.pauseMs);
      asked++;
      try {
        const got = toRow(product, when, await call(getProduct, { id: product.id }), args.city);
        read++;
        if (got === null) unreadable++;
        else if (got !== "elsewhere") events.push(got);
      } catch (e) {
        // One odd lecture is unreadable; Drift is when none can be read.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        drift ??= e;
        unreadable++;
      }
    }
    if (drift && read === 0) throw drift;

    return {
      source: "Folkeuniversitetet (fuau.dk)",
      // The list drops what is over, so today's may be gone; an empty one is no programme.
      complete: from > now && unreadable === 0 && listed.length > 0 && listed.length >= total && asked === found.length,
      unreadable,
      events,
    };
  },
});
