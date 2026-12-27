// From captures/event-list/GET-det-sker-id.shape.json: an event's page, for its text, its price and the museum's address.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { addressOf, slugOf } from "../lib/events";

export default defineOperation({
  name: "GET /det-sker/:slug",
  effect: "read",
  rest: { method: "GET", path: "/det-sker/:slug" },
  html: {
    fields: {
      sections: { each: ".article__section:not(:has(h1, figure))", in: "#main-content article", fields: { lines: { css: ":scope", lines: true } } },
      ticket: { css: '#main-content a[href^="https://billet.hirschsprung.dk/"]', attr: "href" },
      contact: { css: "footer .foldable > div", lines: true },
    },
  },
  variables: z.object({ slug: z.string().min(1) }),
  response: z
    .object({
      sections: z.array(z.object({ lines: z.array(z.string()) })),
      ticket: z.string().nullable() /* the ticket office, when a ticket is sold for it */,
      contact: z.array(z.string()) /* Den Hirschsprungske Samling, Stockholmsgade 20, 2100 København Ø, Tlf. … */,
    })
    .transform((page, ctx) => {
      const place = addressOf(page.contact);
      if (!place) {
        ctx.addIssue({ code: "custom", path: ["contact"], message: "the foot of the page has no name and address" });
        return z.NEVER;
      }
      return { lines: page.sections.flatMap((s) => s.lines), ticket: page.ticket, place };
    }),
  needs: { slug: { from: "GET /det-sker", pick: (r: { events: { url: string }[] }) => r.events.map((e) => slugOf(e.url)).find(Boolean) } },
});
