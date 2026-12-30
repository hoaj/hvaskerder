import { z } from "zod";
import { CITY_HELP, CITY_IDS } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getEventPage from "../operations/getEventPage";
import getRegistration from "../operations/getRegistration";
import listEvents from "../operations/listEvents";
import { BOXES, isIn, isTest, toRow, type ListEvent, type Row } from "../lib/races";

/** Events read at most in one run, two requests each, one at a time: a fortnight in Copenhagen holds a few. */
const MAX_EVENTS = 40;
const isRealDate = (s: string) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

/** One read, or why not: Drift on this event's page, or a network failure. A block by the site always ends the run. */
async function attempt<T>(read: () => Promise<T>): Promise<{ value?: T; drift?: Failure }> {
  try {
    return { value: await read() };
  } catch (e) {
    if (!(e instanceof Failure)) throw e;
    if (e.kind === "drift") return { drift: e };
    if (e.kind === "network" && !e.details.blocked) return {};
    throw e;
  }
}

export default defineCommand({
  name: "event list",
  summary:
    "Races in Copenhagen and Frederiksberg, or in another city with --city, on a day or period, from race result's event calendar (the timer's races: runs, trail runs, rides, swims), soonest first: first start, each distance and its start, address, organiser, the entry fee one can sign up at now, and the registration page",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also races the page marks as cancelled or postponed"),
    city: z.enum(CITY_IDS).default("kbh").describe(CITY_HELP),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most races to return (default 40)"),
  }),
  uses: [listEvents, getEventPage, getRegistration],
  output: z.object({
    source: z.string().min(1),
    total: z.number().int().min(0),
    complete: z.boolean(),
    unreadable: z.number().int().min(0),
    events: z.array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        date: isoDate,
        time: hhmm.nullable(),
        endTime: z.null(),
        venue: z.string().min(1).nullable(),
        address: z.string().min(1).nullable(),
        area: z.string().min(1),
        categories: z.array(z.string().min(1)),
        sport: z.string().min(1).nullable(),
        distances: z.array(z.object({ name: z.string().min(1), time: hhmm.nullable() })),
        organiser: z.string().min(1).nullable(),
        free: z.boolean().nullable(),
        priceMinDKK: z.number().min(0).nullable(),
        priceMaxDKK: z.number().min(0).nullable(),
        priceText: z.string().min(1).nullable(),
        registrationOpen: z.boolean(),
        soldOut: z.boolean(),
        cancelled: z.boolean(),
        url: z.string().url(),
        ticketUrl: z.string().url().nullable(),
        description: z.string().min(1).nullable(),
      }),
    ),
  }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const groups = await call(listEvents, { bounds: BOXES[args.city], dateFrom: from, dateTo: to, limit: 200 });
    const more = groups.some((g) => g.HasMore);
    // a race that began before the period and goes on into it is left out: its row is on its first day
    const listed: ListEvent[] = groups
      .flatMap((g) => g.Events ?? [])
      .filter((e) => e.dateFrom >= from && e.dateFrom <= to && !isTest(e.name))
      .sort((a, b) => a.dateFrom.localeCompare(b.dateFrom) || a.id - b.id);

    const toRead = listed.slice(0, MAX_EVENTS);
    let missed = listed.length - toRead.length;
    let read = 0;
    let pages = 0;
    let requests = 1;
    let firstDrift: Failure | null = null;
    const rows: Row[] = [];
    for (let i = 0; i < toRead.length; i++) {
      const e = toRead[i]!;
      const id = String(e.id);
      requests++;
      const page = await attempt(() => call(getEventPage, { id }));
      if (!page.value) {
        missed++;
        if (page.drift) {
          firstDrift ??= page.drift;
          continue;
        }
        missed += toRead.length - i - 1; // the site is not answering: send it nothing more
        break;
      }
      pages++;
      const a = page.value.event.location?.address;
      if (!isIn(args.city, a?.postalCode, [a?.addressLocality, e.location])) continue;
      requests++;
      const reg = await attempt(() => call(getRegistration, { id }));
      if (!reg.value) {
        missed++;
        if (reg.drift) {
          firstDrift ??= reg.drift;
          continue;
        }
        missed += toRead.length - i - 1;
        break;
      }
      read++;
      rows.push(toRow(e, page.value.event, reg.value, args.city, Date.now()));
    }
    // Every page failed the same way, and more than one: the pages changed, not one odd event.
    if (pages === 0 && firstDrift && toRead.length > 1) throw firstDrift;
    note(`${requests} requests`);

    const shown = rows
      .filter((r) => args.includeCancelled || !r.cancelled)
      .sort((a, b) => `${a.date} ${a.time ?? "99"}`.localeCompare(`${b.date} ${b.time ?? "99"}`) || a.id.localeCompare(b.id));
    return {
      source: "raceresult",
      total: shown.length,
      complete: !more && missed === 0 && shown.length <= args.limit,
      unreadable: 0,
      events: shown.slice(0, args.limit),
    };
  },
});
