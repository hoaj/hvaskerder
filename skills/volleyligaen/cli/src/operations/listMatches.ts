// The league's own programme, a server-rendered page read with a plain GET, no Capture: every coming match of the season
// in one table, for the men (`/herrer/kampe/`) or the women. A match has its day without a year, the home team first.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { CLUBS, LEAGUES, mended, pageOf } from "../lib/events";

export default defineOperation({
  name: "GET /:league/kampe/",
  effect: "read",
  rest: { method: "GET", path: "/:league/kampe/", query: () => ({ status: "kommende" }) },
  html: {
    fields: {
      headings: { css: "table.kampprogram td[colspan]", all: true } /* Volleyligaen Herrer 2026/2027 */,
      clubs: { css: 'select option[value*="club_id"]', all: true },
      days: { css: "table.kampprogram td.date", all: true },
      matches: {
        each: "tr.match",
        in: "table.kampprogram",
        fields: { when: "td.date .date_full", teams: { css: ".name_link", all: true }, open: { css: ":scope", attr: "onclick" } },
      },
    },
  },
  variables: z.object({ league: z.enum(LEAGUES) }),
  response: z
    .object({
      headings: z.array(z.string()),
      clubs: z.array(z.string()),
      days: z.array(z.string()),
      matches: z.array(z.object({ when: z.string().min(1) /* 09-01 14:30 */, teams: z.array(z.string().min(1)).min(1).max(2), open: z.string().min(1) /* window.location.href='…/kampe/…/' */ })),
    })
    .superRefine((page, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
      // Rows drawn another way: Drift, not a league that plays no matches.
      if (page.days.length !== page.matches.length) return issue("matches", "the programme has days that are of no match");
      if (page.matches.length === 0) return; // between two seasons
      // A postponed match may have lost a team to a PHP warning of the site's; without a day it is never a row.
      if (page.matches.some((m) => m.teams.length !== 2 && m.when !== "01-01 00:00")) return issue("matches", "a match with a day does not name two teams");
      if (page.matches.some((m) => !pageOf(m))) issue("matches", "a match has no link to its page");
      // A club with a new name, or one no longer in the league: Drift, not a club that plays no matches at home.
      const league = LEAGUES.find((l) => page.headings.some((h) => h.toLowerCase().includes(l)));
      if (!league) return issue("headings", "the programme does not say whether it is the men's or the women's");
      const names = page.clubs.map(mended);
      if (Object.values(CLUBS).some((c) => c[league].some((club) => !names.includes(club)))) issue("clubs", "a club this CLI knows is not among the league's");
    }),
  needs: { league: { value: "herrer" } },
});
