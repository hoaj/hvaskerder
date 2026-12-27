// From captures/event-list/POST-wp-admin-admin-ajax.php.shape.json: the calendar page asks the theme's admin-ajax action
// roberta_calendar_window for a week or a month (42 days) of events, each day of a weekly one by itself and without the days
// the house has taken out. A read, sent as POST. `end` is the day after the last; a period of over about two months is refused.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { startOf } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

export default defineOperation({
  name: "POST /wp-admin/admin-ajax.php",
  effect: "read",
  rest: { method: "POST", path: "/wp-admin/admin-ajax.php", body: (v) => ({ action: v.action, start: v.start, end: v.end }), bodyType: "form" },
  variables: z.object({ action: z.literal("roberta_calendar_window"), start: isoDate, end: isoDate }),
  response: z
    .object({
      success: z.literal(true),
      data: z.object({
        events: z.array(
          z.object({
            id: z.string().regex(/^\d+(?:\|.+)?$/) /* the event's post; with the day when it repeats: 6815|2026-12-29 */,
            title: z.string() /* HTML entities */,
            start: z.string() /* 2026-12-29T20:00, the clock in Aarhus */,
            end: z.string().nullish() /* the same as start when the house gives no end */,
            link: z.string(),
          }),
        ),
      }),
    })
    .superRefine(({ data }, ctx) => {
      // Events none of which can be read are a changed answer.
      if (data.events.length > 0 && !data.events.some((e) => startOf(e.start))) {
        ctx.addIssue({ code: "custom", path: ["data", "events"], message: "no event has a readable start" });
      }
    }),
  needs: { action: { value: "roberta_calendar_window" }, start: { value: day(0) }, end: { value: day(7) } },
});
