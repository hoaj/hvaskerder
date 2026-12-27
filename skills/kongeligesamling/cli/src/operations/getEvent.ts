// From captures/event-list/GET-christiansborg-slot-kalender-id.shape.json: an event's page, whose box says in words when it is held, and what it costs.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { pageOf } from "../lib/events";

export default defineOperation({
  name: "GET /:castle/kalender/:slug/",
  effect: "read",
  rest: { method: "GET", path: "/:castle/kalender/:slug/" },
  html: {
    fields: {
      facts: { each: "div:has(> div.font-bold:first-child + div:last-child)", in: "main", fields: { label: "div:first-child", text: "div:last-child" } },
      lead: "main p.text-h4",
      ticket: { css: 'main a.btn[href^="/loby/"]', attr: "href" },
      street: 'footer [itemprop="streetAddress"]',
      postcode: 'footer [itemprop="postalCode"]',
      town: 'footer [itemprop="addressLocality"]',
    },
  },
  variables: z.object({ castle: z.string().regex(/^[a-z0-9-]+$/), slug: z.string().regex(/^[^/]+$/) }),
  response: z.object({
    facts: z.array(z.object({ label: z.string() /* Lokation, Dato, Pris, Varighed, Sprog, Adgang */, text: z.string() })).min(1),
    lead: z.string().nullable(),
    ticket: z.string().nullable() /* /loby/event/<id>, the ticket office */,
    street: z.string().min(1) /* Christiansborg Slot - Prins Jørgens Gård 5 */,
    postcode: z.string().min(1),
    town: z.string().min(1),
  }),
  needs: {
    castle: { from: "GET /api/events", pick: (r: { url: string }[]) => r.map((e) => pageOf(e.url)?.castle).find(Boolean) },
    slug: { from: "GET /api/events", pick: (r: { url: string }[]) => r.map((e) => pageOf(e.url)?.slug).find(Boolean) },
  },
});
