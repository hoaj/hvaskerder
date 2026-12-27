import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import { driftFingerprint } from "../runtime/fingerprint";
import getEvent from "../operations/getEvent";
import getHours from "../operations/getHours";
import listPages from "../operations/listPages";
import { discoPages, discoPrice, discosOf } from "../lib/disco";
import { changedOf, eventPages, hoursOf, rowsOf, timing, type Address, type Page, type Row } from "../lib/events";
import site from "../site";
import { isRealDate, plain, specialDays, whenOf } from "../lib/when";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1).nullable(),
  endTime: z.string().min(1).nullable(),
  venue: z.string().min(1),
  address: z.string().min(1).nullable(),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  ageFrom: z.number().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1).nullable(),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "The events of Aarhus Kommune's swimming halls and its ice rinks on a day or period, soonest first: the weekly saunagus of Badeanstalten Spanien and Aarhus Svømmestadion, Spanien's yoga and themed evenings (Nytårskur, Valentinsgus), the discos on the ice of Aarhus Skøjtehal, Isdisco and the other events of the rink by Musikhuset, the pool party for children at Lyseng; with start, end, price and age",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also what its page says is cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listPages, getEvent, getHours],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number(), undated: z.array(z.string()) }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");

    const { paths } = await call(listPages, {});
    let drift: Failure | null = null;
    let unreadable = 0;
    /** One page that is gone costs its own events; Drift is when none can be read. */
    const reading = async <T>(read: () => Promise<T>): Promise<T | null> => {
      await Bun.sleep(timing.pauseMs);
      try {
        return await read();
      } catch (e) {
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        note(e.message);
        drift ??= e;
        unreadable++;
        return null;
      }
    };

    const pages: { address: Address; page: Page }[] = [];
    for (const address of eventPages(paths)) {
      const page = await reading(() => call(getEvent, address));
      if (page) pages.push({ address, page });
    }
    if (drift && pages.length === 0) throw drift;

    // A weekly event is not held when its hall is closed, or closes before it ends: each such hall's opening hours, once.
    const special = new Map<string, Map<string, string | null> | null>();
    for (const { address, page } of pages) {
      if (special.has(address.place) || whenOf(page.lines.concat(page.lead ?? []).map(plain), now).weekly.length === 0) continue;
      const hours = hoursOf(paths, address);
      const read = hours && (await reading(() => call(getHours, hours)));
      special.set(address.place, hours && !read ? null : specialDays((read?.lines ?? []).map(plain), changedOf(read?.labels ?? []) ?? now));
    }

    const rows: Row[] = [];
    const undated: string[] = [];
    for (const { address, page } of pages) {
      const closed = special.get(address.place);
      const own = rowsOf(address, page, closed ?? new Map(), now, from, to);
      if (!own.dated) undated.push(plain(page.title));
      if (own.unread) unreadable++;
      // Opening hours that could not be read say nothing of a weekly event: it is left out, and `unreadable` has counted it.
      if (closed !== null) rows.push(...own.rows.filter((r) => args.includeCancelled || !r.cancelled));
    }
    // The ice hall has no page of events: its discos stand on its page of opening hours.
    const ice = discoPages(paths);
    if (!ice.hours) unreadable++;
    const hall = ice.hours && (await reading(() => call(getHours, ice.hours!)));
    if (hall) {
      const own = discosOf(ice.hours!, hall.lines.map(plain), changedOf(hall.labels) ?? now, from, to);
      if (own.unread) unreadable++;
      const prices = own.rows.length > 0 && ice.prices && (await reading(() => call(getHours, ice.prices!)));
      rows.push(...own.rows.map((r) => ({ ...r, ...(prices && discoPrice(prices.lines.map(plain))) })));
    }

    // Pages none of which says when it is on are written in a way this CLI no longer reads.
    if (undated.length === pages.length) {
      throw new Failure("drift", `${getEvent.name}: none of the ${pages.length} pages of events says when it is on.`, {
        fingerprint: driftFingerprint(site, getEvent.name, "html", "lines", "no_date"),
        diff: [{ path: "lines", code: "no_date" }],
      });
    }
    rows.sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`));
    return {
      source: "Aarhus Kommunes svømmehaller og skøjtebaner (vigirbyenpuls.dk)",
      // A page stays when its event has begun, so today's are here all day; it says nothing of what was on before.
      complete: from >= now && unreadable === 0 && rows.length <= args.limit,
      unreadable,
      undated,
      events: rows.slice(0, args.limit),
    };
  },
});
