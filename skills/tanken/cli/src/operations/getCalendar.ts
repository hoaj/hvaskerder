// The calendar's own script, beside its page (captures/event-list/GET-pages-aktiviteter-aktiviteter.html.shape.json). The
// Capture does not record scripts, so this Contract is written from the file: `const eventData` holds every activity of
// every place, a week's rhythm or a single date, and `const locations` the places. The page works out the days from them.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { isReadable, literalOf } from "../lib/events";

const entry = z.object({
  location: z.string().min(1) /* graven, guldbergsgade, vestergade */,
  title: z.string(),
  weekday: z.number().nullish() /* 0 is Sunday */,
  date: z.string().nullish() /* 2027-01-05: the page's code reads it, no entry had one in December 2026 */,
  start: z.string().nullish() /* 17:00 */,
  end: z.string().nullish(),
  url: z.string().nullish() /* /pages/aktiviteter/quiz-kbh.html */,
});
const place = z.object({ name: z.string().min(1) });

export default defineOperation({
  name: "GET /pages/aktiviteter/aktiviteter.js",
  effect: "read",
  rest: { method: "GET", path: "/pages/aktiviteter/aktiviteter.js" },
  variables: z.object({}),
  response: z
    .string()
    .transform((script) => ({ entries: literalOf(script, "eventData"), locations: literalOf(script, "locations") }))
    .pipe(
      z.object({
        entries: z.array(entry),
        // A place that is renamed or gone is Drift, not a place with nothing on.
        locations: z.object({ graven: place, guldbergsgade: place }),
      }),
    )
    .superRefine(({ entries }, ctx) => {
      // Entries none of which can be read are a changed calendar.
      if (entries.length > 0 && !entries.some(isReadable)) {
        ctx.addIssue({ code: "custom", path: ["entries"], message: "no entry of the calendar has a title, a start and a weekday or a date" });
      }
    }),
});
