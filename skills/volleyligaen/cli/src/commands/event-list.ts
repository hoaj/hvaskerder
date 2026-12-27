import { z } from "zod";
import { citiesOf, CITY_HELP } from "../../../../cities";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getMatch from "../operations/getMatch";
import listMatches from "../operations/listMatches";
import { CLUBS, dayOf, isRealDate, LEAGUES, mended, pageOf, timing, toRow, type ClubCity, type League, type Match, type Page, type Row } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1).nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1).nullable(),
  description: z.string().min(1),
});

export default defineCommand({
  name: "event list",
  summary:
    "Top volleyball in Copenhagen on a day or period, soonest first: the home matches of Amager Volley's men in Volleyligaen (Sundbyhal 1), play-offs included; or in Aarhus with --city (ASV Elite's men and women, Århus Gl. Stadionhal); with opponent, start, hall and address",
  args: z.object({
    from: isoDate.optional().describe("first date a match is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date a match is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also matches called off (the site marks none, so this changes nothing)"),
    city: z.enum(citiesOf(CLUBS)).default("kbh").describe(CITY_HELP),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most matches to return (default 40)"),
  }),
  uses: [listMatches, getMatch],
  output: z.object({ source: z.string().min(1), events: z.array(row), complete: z.boolean(), unreadable: z.number(), elsewhere: z.array(z.string()) }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const city = args.city as ClubCity;

    let unreadable = 0;
    const home: { match: Match; league: League; day: string }[] = [];
    for (const league of LEAGUES) {
      const clubs: readonly string[] = CLUBS[city][league];
      if (clubs.length === 0) continue;
      const { matches } = await call(listMatches, { league });
      for (const match of matches) {
        if (!clubs.includes(mended(match.teams[0]!))) continue;
        const day = dayOf(match.when, now);
        if (day === null) unreadable++;
        // Without a day: postponed, and not on any day until it has a new one.
        else if (day !== "none" && day >= from && day <= to) home.push({ match, league, day });
      }
    }
    home.sort((a, b) => `${a.day} ${a.match.when.slice(6)}`.localeCompare(`${b.day} ${b.match.when.slice(6)}`));

    // The hall is on the match's own page alone: a home match may be played out of town.
    const rows: Row[] = [];
    const elsewhere: string[] = [];
    const asked = home.slice(0, args.limit);
    let drift: Failure | null = null;
    let gone = 0;
    for (const { match, league, day } of asked) {
      const id = pageOf(match)!;
      await Bun.sleep(timing.pauseMs);
      let page: Page;
      try {
        page = await call(getMatch, { match: id });
      } catch (e) {
        // One page that is gone costs its own match; Drift is when none can be read.
        if (!(e instanceof Failure) || e.kind !== "drift") throw e;
        note(e.message);
        drift ??= e;
        gone++;
        continue;
      }
      const r = toRow(id, match, page, league, city);
      if (r === "elsewhere") elsewhere.push(`${day} ${match.teams.map(mended).join(" – ")}`);
      else if (r === null) unreadable++;
      // the page's own day decides, when the two differ
      else if (r !== "none" && r.date >= from && r.date <= to) rows.push(r);
    }
    if (drift && gone === asked.length) throw drift;
    unreadable += gone;
    return {
      source: "Volleyligaen (volleyligaen.dk)",
      complete: from > now && unreadable === 0 && home.length <= args.limit,
      unreadable,
      elsewhere,
      events: rows,
    };
  },
});
