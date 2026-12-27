// From captures/event-list/GET-wp-json-tribe-events-v1-events.shape.json (GET /wp-json/tribe/events/v1/events):
// The Events Calendar's public REST API behind the house's calendar page.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { isReadable } from "../lib/events";

const venue = z.object({
  venue: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  zip: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
});

export default defineOperation({
  name: "GET /wp-json/tribe/events/v1/events",
  effect: "read",
  rest: {
    method: "GET",
    path: "/wp-json/tribe/events/v1/events",
    query: (v) => ({ ends_after: v.ends_after, starts_before: v.starts_before, per_page: v.per_page, page: v.page }),
  },
  variables: z.object({
    // YYYY-MM-DD. The calendar's day ends at 04:00: these are the events that end after 03:59:59 on the day after
    // ends_after, and start before 03:59:59 on the day after starts_before
    ends_after: z.string(),
    starts_before: z.string(),
    per_page: z.string(),
    page: z.string(),
  }),
  response: z
    .object({
      events: z.array(
        z.object({
          id: z.number(),
          // empty when the house wrote the name in the text alone
          title: z.string(),
          description: z.string().nullable().optional(),
          url: z.string(),
          all_day: z.boolean(),
          // the wall clock in Copenhagen, "YYYY-MM-DD HH:MM:SS": when the house is booked, which may be longer than the event
          start_date: z.string(),
          end_date: z.string(),
          // mostly empty; the text says what it costs
          cost: z.string().nullable().optional(),
          website: z.string().nullable().optional(),
          hide_from_listings: z.boolean().optional(),
          organizer: z.array(z.object({ organizer: z.string() })).optional(),
          // an event with no place has an empty list here: it is in the house
          venue: z.union([venue, z.array(z.unknown()).max(0)]).nullable().optional(),
        }),
      ),
      total: z.number(),
      total_pages: z.number(),
    })
    .superRefine(({ events }, ctx) => {
      // An empty period is an empty list; events none of which can be read are a changed calendar.
      if (events.length > 0 && !events.some(isReadable)) {
        ctx.addIssue({ code: "custom", path: ["events"], message: "no event in the calendar has a start" });
      }
    }),
  needs: { ends_after: { value: "2026-11-30" }, starts_before: { value: "2027-12-31" }, per_page: { value: "50" }, page: { value: "1" } },
});
