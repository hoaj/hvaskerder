// From captures/event-list/GET-wp-json-wp-v2-event.shape.json: WordPress's own REST list of the calendar's event posts,
// asked for by id (`include`, at most 100), for what the calendar leaves out: the text and the weekdays an event is on.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /wp-json/wp/v2/event",
  effect: "read",
  rest: {
    method: "GET",
    path: "/wp-json/wp/v2/event",
    query: (v) => ({ include: v.include, per_page: 100, _fields: "id,acf.event_description,acf.event_recurring_event_days,acf.booking_link" }),
  },
  variables: z.object({ include: z.string().regex(/^\d+(,\d+){0,99}$/, "up to 100 post ids, comma-separated") }),
  response: z.array(
    z.object({
      id: z.number(),
      acf: z.object({
        event_description: z.string().nullish(),
        event_recurring_event_days: z.union([z.array(z.string()), z.string(), z.boolean()]).nullable() /* ["2"] is Tuesday; "" or [] for an event of one day */,
        booking_link: z.string().nullish(),
      }),
    }),
  ),
  needs: { include: { from: "POST /wp-admin/admin-ajax.php", pick: (r: { data: { events: { id: string }[] } }) => r.data.events[0]?.id.split("|")[0] } },
});
