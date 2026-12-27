import { z } from "zod";
import { CITY_HELP, CITY_IDS } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getActivity from "../operations/getActivity";
import listActivities from "../operations/listActivities";
import { BRANCHES, isAsked, isRealDate, partsOf, read, rowsOf, timing, type Card, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().nullable(),
  branch: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().nullable(),
  venue: z.string().nullable(),
  address: z.string().nullable(),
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
    "What the local branches of Ældre Sagen (DaneAge) hold in Copenhagen, Aarhus or Svendborg (--city) on a day or period, soonest first, of what is open to all, not to members only: talks, IT workshops and drop-in IT cafés, song afternoons, shared meals, tours, and the weekly walks one just turns up to; each with start, end, place, what one pays who is no member, and its text. Its teams, classes, clubs and packages for a season, its members' meetings and its coach trips are left out",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    city: z.enum(CITY_IDS).default("kbh").describe(CITY_HELP),
    includeCancelled: z.boolean().default(false).describe("also what the page says is cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most rows to return (default 40)"),
  }),
  uses: [listActivities, getActivity],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const started = Date.now();
    const pause = () => Bun.sleep(timing.pauseMs);

    const asked = new Map<string, Card>();
    let whole = true;
    let unreadable = 0;
    for (const [i, branch] of BRANCHES[args.city].entries()) {
      if (i > 0) await pause();
      const { total, cards } = await call(listActivities, { branch });
      whole &&= cards.length >= Number(total);
      for (const card of cards) {
        const ask = isAsked(card, to);
        if (ask === null) unreadable++;
        else if (ask) asked.set(card.path!, card);
      }
    }

    // The list has neither hours nor place nor price, and does not tell a talk from a season's team: one request per activity.
    const found: Row[] = [];
    let got = 0;
    let drift: Failure | null = null;
    for (const card of asked.values()) {
      if (Date.now() - started >= timing.maxMs) {
        whole = false;
        break;
      }
      await pause();
      try {
        const activity = read(card, await call(getActivity, partsOf(card.path)!), args.city);
        if (activity === null) unreadable++;
        else got++;
        if (activity && activity !== "out") found.push(...rowsOf(activity, from, to));
      } catch (e) {
        // One page that is gone is unreadable; Drift is when none can be read.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        drift ??= e;
        unreadable++;
      }
    }
    if (drift && got === 0) throw drift;

    const events = found.filter((e) => args.includeCancelled || !e.cancelled).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    return {
      source: "Ældre Sagen (aeldresagen.dk)",
      // The lists drop what is over, so today's may be gone.
      complete: from > now && whole && unreadable === 0 && events.length <= args.limit,
      unreadable,
      events: events.slice(0, args.limit),
    };
  },
});
