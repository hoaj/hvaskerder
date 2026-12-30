import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import listConcerts from "../operations/listConcerts";
import readBoulevarden from "../operations/readBoulevarden";
import readDenGyldneKro from "../operations/readDenGyldneKro";
import readDowntownHostel from "../operations/readDowntownHostel";
import readGuldhornene from "../operations/readGuldhornene";
import readKaelderBar from "../operations/readKaelderBar";
import readProudMary from "../operations/readProudMary";
import readPv from "../operations/readPv";
import readSmagloesLoeb from "../operations/readSmagloesLoeb";
import readSmagloesQuiz from "../operations/readSmagloesQuiz";
import readStudenterbaren from "../operations/readStudenterbaren";
import readToKolde from "../operations/readToKolde";
import readWillis from "../operations/readWillis";
import { fallsOn, isRealDate, nextDay, today, type Span } from "../lib/days";
import { pageOperation, type Stated } from "../lib/page";
import { PAGES, PAGE_KEYS, type Night, type PageKey } from "../lib/pages";
import { concertRow, isPrivate, nightRow, type Row } from "../lib/rows";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
/** Between two pages of one site, and how long one page may take. Changed by the tests. */
export const timing = { pauseMs: 1000, giveUpMs: 20_000 };

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  ageFrom: z.number().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

const CONCERTS = "concerts";
type Read = PageKey | typeof CONCERTS;
const hostOf = (what: Read) => new URL(PAGES[what === CONCERTS ? "smagloesquiz" : what].url).host;

/** Ends a page that never answers, so the other bars do not wait for it: the runtime has no limit of its own. */
async function within<T>(answer: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Failure("network", `no answer in ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([answer, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether a failed page tells that its nights are gone: it is there without them (a changed page), or it is not there
 * (404, 410). A site that refuses the request (403) or sends it elsewhere says nothing of them.
 */
const dropped = (e: Failure) => {
  const [failure, , code] = e.fingerprint?.split(":").slice(3) ?? [];
  return e.kind === "drift" && failure !== "auth" && (failure !== "http" || code === "404" || code === "410");
};

export default defineCommand({
  name: "event list",
  summary:
    "The weekly nights at bars in Copenhagen, or in Aarhus with --city, on a day or period, soonest first: pub quizzes, music bingo, karaoke, beer pong, live music, a game night, a free stand-up open mic, a pool tournament and a 5 km run from a café. Copenhagen: Proud Mary Pub and the bar of Copenhagen Downtown Hostel. Aarhus: Den Gyldne Kro, Boulevarden, Café Guldhornene, Willi's, To Kolde, Café Smagløs (its concerts too), PV, Kælder Bar and Studenterbaren. Each with the start, price and age limit that the bar's page states",
  args: z.object({
    city: z.enum(citiesOf(Object.fromEntries(PAGE_KEYS.map((key) => [PAGES[key].city, true])))).default("kbh").describe(CITY_HELP),
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also concerts (Aarhus) whose title says they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(60).describe("most events to return (default 60)"),
  }),
  uses: [readDenGyldneKro, readBoulevarden, readGuldhornene, readWillis, readToKolde, readSmagloesQuiz, readSmagloesLoeb, listConcerts, readPv, readKaelderBar, readStudenterbaren, readProudMary, readDowntownHostel],
  output: z.object({
    source: z.string().min(1),
    events: z.array(row),
    complete: z.boolean(),
    unreadable: z.number(),
    notRead: z.array(z.object({ venue: z.string().min(1), nights: z.array(z.string()), why: z.string().min(1) })),
  }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    // Only the nights that may fall in the period, and their pages. Three weeks hold every weekday, also around New Year.
    const start: string[] = [];
    for (let date = from; date <= to && start.length < 21; date = nextDay(date)) start.push(date);
    const due = new Map(PAGE_KEYS.filter((key) => PAGES[key].city === args.city).map((key) => [key, Object.entries(PAGES[key].nights as Record<string, Night>).filter(([, { days }]) => start.some((date) => fallsOn(days, date)))] as const).filter(([, nights]) => nights.length > 0));

    const rows: Row[] = [];
    const nights: { key: PageKey; night: string; days: readonly number[]; stated: Stated; closed: Span[] }[] = [];
    const notRead: { venue: string; nights: string[]; why: string }[] = [];
    const failures: Failure[] = [];
    let unreadable = 0;
    /** Whether something that is on may lack from the answer. */
    let missing = false;
    let answered = 0;

    /** The nights of a page that give no row, and why. A page that says nothing of a night has dropped it: its rows are gone. */
    const without = (key: PageKey, why: string, which = due.get(key)!) => {
      unreadable += which.length;
      notRead.push({ venue: PAGES[key].venue, nights: [...new Set(which.map(([, night]) => night.title))], why });
    };
    const readOne = async (what: Read) => {
      try {
        if (what === CONCERTS) {
          const { cards } = await within(call(listConcerts, {}), timing.giveUpMs);
          for (const card of cards) {
            const concert = concertRow(card);
            if (!concert) {
              unreadable++;
              missing = true;
            } else if (concert.date >= from && concert.date <= to && !isPrivate(concert.title) && (args.includeCancelled || !concert.cancelled)) {
              rows.push(concert);
            }
          }
        } else {
          const page = await within(call(pageOperation(what, { lenient: true }), {}), timing.giveUpMs);
          const stated = page.nights as Record<string, Stated | null>;
          if (page.unclear) without(what, "the page says that it is closed, on days that could not be read");
          else {
            const off = due.get(what)!.filter(([night]) => !stated[night]);
            if (off.length) without(what, "the page no longer states it", off);
            for (const [night, { days }] of due.get(what)!) if (stated[night]) nights.push({ key: what, night, days, stated: stated[night], closed: page.closed });
          }
        }
        answered++;
      } catch (e) {
        if (!(e instanceof Failure) || (e.kind !== "drift" && e.kind !== "network")) throw e;
        failures.push(e);
        note(e.message);
        if (!dropped(e)) missing = true;
        const why = dropped(e) ? "the page has changed" : e.kind === "network" ? "the page did not answer" : "the site refused the request or sent it elsewhere";
        if (what !== CONCERTS) return without(what, why);
        // a concert has a date of its own, so one that was there may still be on
        missing = true;
        unreadable++;
        notRead.push({ venue: PAGES.smagloesquiz.venue, nights: ["concerts"], why });
      }
    };
    // Each site on its own, so one that is slow or gone holds up no other; one site's pages a second apart.
    await Promise.all(
      [...Map.groupBy<string, Read>([...due.keys(), ...(PAGES.smagloesquiz.city === args.city ? [CONCERTS] as const : [])], hostOf).values()].map(async (pages) => {
        for (const [i, page] of pages.entries()) {
          if (i) await Bun.sleep(timing.pauseMs);
          await readOne(page);
        }
      }),
    );
    // No page failed and none answered when no night is due (a holiday): an empty answer, not a failure.
    if (!answered && failures.length) throw failures.find((f) => f.kind === "drift") ?? failures[0]!;

    // A weekly night has no last day: one row over the limit is enough to know that there are more.
    let weekly = 0;
    for (let date = from; date <= to && nights.length > 0 && weekly <= args.limit; date = nextDay(date)) {
      for (const { key, night, days, stated, closed } of nights) {
        if (!fallsOn(days, date) || closed.some((c) => c.from <= date && date <= c.to)) continue;
        rows.push(nightRow(key, night, stated, date));
        weekly++;
      }
    }
    rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"} ${a.id}`.localeCompare(`${b.date} ${b.time ?? "99:99"} ${b.id}`));
    return {
      source: "Bars (their own websites)",
      events: rows.slice(0, args.limit),
      // False when an event may be missing. A night that its page no longer states is not missing but off, so it only counts
      // in `unreadable`: the website keeps the rows it has of a day whose answer is not complete, and must not keep that one.
      complete: from >= now && !missing && rows.length <= args.limit,
      unreadable,
      notRead,
    };
  },
});
