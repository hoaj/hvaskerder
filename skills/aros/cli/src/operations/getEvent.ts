// From captures/event-list/GET-kalender-id.shape.json: an event's own page. The calendar has neither the price, the room,
// the text nor the ticket link.
import { z } from "zod";
import { showingOf, type Entry } from "../lib/events";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /kalender/:slug/",
  effect: "read",
  rest: { method: "GET", path: "/kalender/:slug/" },
  html: {
    fields: {
      facts: { each: ".hero__info-column", in: ".hero__info", fields: { label: ".h4", value: ".h3" } },
      ticket: { css: '.hero__info-column[class~="--cta"] a', attr: "href" },
      texts: { each: ".rte", in: "main", fields: { lines: { css: ":scope", lines: true } } },
    },
  },
  variables: z.object({ slug: z.string().min(1) }),
  response: z.object({
    facts: z.array(z.object({ label: z.string().nullable() /* Tidspunkt, Placering, Pris */, value: z.string().nullable() })).min(1),
    ticket: z.string().nullable(),
    texts: z.array(z.object({ lines: z.array(z.string()) })),
  }),
  needs: { slug: { from: "POST /api/events", pick: (r: { events: Entry[] }) => r.events.map((e) => showingOf(e)?.id).find(Boolean) } },
});
