// From captures/event-list/GET-api-events.shape.json: every coming event and exhibition at the six castles, as the calendar's own script asks for it.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /api/events",
  effect: "read",
  rest: { method: "GET", path: "/api/events", query: () => ({ culture: "da-DK", locations: "", type: "", date: "" }) },
  variables: z.object({}),
  response: z.array(
    z.object({
      name: z.string(),
      startDate: z.string() /* 2027-01-06T00:00:00: the first day; the hours are on the event's page only */,
      endDate: z.string() /* the last day of a series, or the same day */,
      location: z.string() /* Christiansborg Slot */,
      description: z.string().nullable() /* one or two sentences, or empty */,
      type: z.string().nullable() /* Rundvisning, Kammeret, KLUB, Udstilling */,
      url: z.string() /* /<castle>/kalender/<slug>/ */,
      isSoldOut: z.boolean(),
    }),
  ),
});
