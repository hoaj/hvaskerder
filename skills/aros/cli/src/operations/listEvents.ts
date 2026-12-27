// From captures/event-list/POST-api-events.shape.json: what the calendar page asks for the days it shows, one entry per
// showing. A search, so a read whatever its method. The page sends the times its days begin; a date alone does the same.
import { z } from "zod";
import { showingOf } from "../lib/events";
import { defineOperation } from "../runtime/operation";

const event = z.object({
  date: z.string() /* 2027-01-13T00:00:00.0000000, the day alone */,
  timeLabel: z.string().nullish() /* Kl. 19:00 - 19:45 */,
  title: z.string(),
  description: z.string().nullish() /* one sentence, or "" */,
  categoryLabels: z.array(z.string()).nullish(),
  url: z.string() /* /kalender/<slug>/ */,
});

export default defineOperation({
  name: "POST /api/events",
  effect: "read",
  rest: {
    method: "POST",
    path: "/api/events",
    // With no last day it gives all that is planned, about a year ahead: what `check` asks.
    body: (v) => ({ culture: "da-DK", categoryIds: [], startDate: v.from ?? new Date().toISOString().slice(0, 10), endDate: v.to }),
  },
  variables: z.object({ from: z.string().optional(), to: z.string().optional() }),
  response: z.object({ events: z.array(event) }).superRefine(({ events }, ctx) => {
    // A day with nothing on is an empty list; events none of which can be read are a changed calendar.
    if (events.length > 0 && !events.some((e) => showingOf(e) !== null)) {
      ctx.addIssue({ code: "custom", path: ["events"], message: "no event in the calendar has a day, a title and a page" });
    }
  }),
});
