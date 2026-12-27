import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getTalk from "../operations/getTalk";
import getTalkBelow from "../operations/getTalkBelow";
import listTalks from "../operations/listTalks";
import { isCancelled, isRealDate, matches, pageOf, placeOf, timing, toRow, whenOf, type Card, type Place, type Row, type When } from "../lib/events";

/** The whole programme is some 460 talks and courses, 30 a page. */
const MAX_PAGES = 30;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

/** The months from one date to another, 1 to 12; none when they are the whole year. */
function monthsOf(from: string, to: string): number[] {
  const at = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
  const n = at(to) - at(from) + 1;
  return n >= 12 ? [] : Array.from({ length: n }, (_, i) => ((at(from) + i) % 12) + 1);
}

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subject: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().min(1),
  venue: z.string().nullable(),
  address: z.string().nullable(),
  area: z.string().nullable(),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "The single talks and theme days of Københavns Folkeuniversitet (fukbh.dk) in Copenhagen and Frederiksberg on a day or period, soonest first: an evening or a Saturday on history, philosophy, art, literature, film, society, health or science, and city walks in spring, each with its start, end, place, price, whether it is full, and its text; open to everyone; no courses of several meetings and nothing in other towns",
  args: z.object({
    from: isoDate.optional().describe("first date a talk is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a talk is on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title, the subject, the teacher or the place (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also talks the site marks as cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most talks to return (default 40)"),
  }),
  uses: [listTalks, getTalk, getTalkBelow],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    // Every page of the period's months: the site's own order by date has gaps.
    const months = monthsOf(from, to);
    const cards = new Map<string, Card>();
    let total = 0;
    let pages = 0;
    for (let got = 1; got > 0 && pages < MAX_PAGES && (pages === 0 || cards.size < total); pages++) {
      if (pages > 0) await Bun.sleep(timing.pauseMs);
      const r = await call(listTalks, { months, page: pages });
      total = r.total;
      got = r.cards.length;
      for (const c of r.cards) cards.set(c.url, c);
    }

    let unreadable = 0;
    const found: { card: Card; page: NonNullable<ReturnType<typeof pageOf>>; when: When; place: Place }[] = [];
    for (const card of cards.values()) {
      const when = whenOf(card);
      if (when === null) unreadable++;
      if (when === null || when === "course" || when.date < from || when.date > to) continue;
      const [page, place] = [pageOf(card.url), placeOf(card.facts.find((f) => f.startsWith("Sted:"))?.slice(5).trim() ?? null)];
      if (place === "elsewhere" || (isCancelled(card) && !args.includeCancelled) || !matches(card, args.query)) continue;
      if (!page || !place) unreadable++;
      else found.push({ card, page, when, place });
    }
    found.sort((a, b) => `${a.when.date} ${a.when.time}`.localeCompare(`${b.when.date} ${b.when.time}`));

    // One page per talk, one after the other: only there is its text.
    const events: Row[] = [];
    let drift: Failure | null = null;
    let read = 0;
    for (const { card, page, when, place } of found.slice(0, args.limit)) {
      await Bun.sleep(timing.pauseMs);
      let text: string[] = [];
      try {
        text = (page.area ? await call(getTalkBelow, { ...page, area: page.area }) : await call(getTalk, page)).text;
        read++;
      } catch (e) {
        // One odd page is a talk without its text; Drift is when none can be read.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        drift ??= e;
      }
      events.push(toRow(card, when, place, text));
    }
    if (drift && read === 0) throw drift;
    note(`${pages + events.length} requests`);
    return {
      source: "Københavns Folkeuniversitet (fukbh.dk)",
      events,
      total: found.length,
      // The programme may drop what is over, so today's may be gone. The site says how many there are, also when there are none.
      complete: from > now && unreadable === 0 && cards.size >= total && found.length <= args.limit,
      unreadable,
    };
  },
});
