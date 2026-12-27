// Drafted from the feed's own answer (no Capture: robots.txt asks for 5 seconds between requests, and a page load sends
// many). The call behind the museum's calendar page: every showing from today on, soonest first, grouped by date.
// `limit` and `offset` count showings, so a date may go on in the next page.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /cms/events",
  effect: "read",
  rest: { method: "GET", path: "/cms/events", query: (v) => ({ queryByDate: "true", dateFilter: "all_dates", limit: v.limit, offset: v.offset }) },
  variables: z.object({ limit: z.string(), offset: z.string() }),
  response: z.object({
    hasMore: z.boolean(),
    events: z.array(
      z.object({
        date: z.string(),
        events: z.array(
          z.object({
            event: z.object({
              id: z.string().min(1),
              title: z.string(),
              // HTML, with the price in a line of its own
              description: z.string().nullish(),
              // "guided_tours:guided_tour", "lectures_and_conversations"; "" for a journey
              type: z.string().nullish(),
              // on the site: "/besoeg-os/kalender/guidet-tur-maya"
              url: z.string().min(1),
              // the ticket shop
              cta_url: z.string().nullish(),
            }),
            event_date: z.object({
              id: z.string().min(1),
              // the clock in Copenhagen: "2026-12-27T10:30:00"
              start_date: z.string(),
              // "" when it has none
              end_date: z.string().nullish(),
              tag: z.string().nullish(),
            }),
          }),
        ),
      }),
    ),
  }),
  needs: { limit: { value: "1" }, offset: { value: "0" } },
});
