// From captures/event-list/GET-det-sker-id.shape.json: an event's own page. The list has neither the price, the ticket
// link nor the whole text.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /det-sker/:slug",
  effect: "read",
  rest: { method: "GET", path: "/det-sker/:slug" },
  html: {
    fields: {
      // "Om arrangementet": Arrangør, Kategori, Pris, Bestil billet, Sted
      about: {
        each: "li.list-group-item",
        in: "article ul.list-group",
        fields: { label: "p.small", value: "p.mb-0:not(.small)", link: { css: "a[href]", attr: "href" } },
      },
      text: { css: "article .col-lg-7", lines: true },
    },
  },
  variables: z.object({ slug: z.string().min(1) }),
  response: z.object({
    about: z.array(z.object({ label: z.string().nullable(), value: z.string().nullable(), link: z.string().nullable() })).min(1),
    text: z.array(z.string()).nullable(),
  }),
  needs: {
    slug: {
      from: "GET /alle-arrangementer",
      pick: (r: { items: { url: string }[] }) => r.items.map((i) => /^\/det-sker\/([^/?#]+)$/.exec(i.url)?.[1]).find(Boolean),
    },
  },
});
