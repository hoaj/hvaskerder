// DGI Byen's own calendar, on its website: another host than the booking list's (`host`), read with a plain GET, no
// Capture. The page is server-rendered by Next.js and holds every coming event, a month at a time, in its
// `self.__next_f.push` scripts: the day, the hours, the place, the price, the text and the ticket link of each, so no
// event's page is asked for. It has no next page, and an event leaves it once it is over.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { SITE, readCalendar, type Entry } from "../lib/calendar";

export default defineOperation({
  name: "GET /da/dgi-byens-kalender",
  effect: "read",
  host: { origin: SITE, headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" } },
  rest: { method: "GET", path: "/da/dgi-byens-kalender" },
  html: { fields: { scripts: { css: "script", all: true } } },
  variables: z.object({}),
  response: z.object({ scripts: z.array(z.string()) }).transform((page, ctx): { events: Entry[] } => {
    const events = readCalendar(page.scripts);
    if (typeof events === "string") {
      ctx.addIssue({ code: "custom", path: ["events"], message: events });
      return z.NEVER;
    }
    return { events };
  }),
});
