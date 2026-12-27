// The page of an event of a hall, server-rendered by Umbraco and read with a plain GET, no Capture. When it is on stands in
// its text, as a date or as a weekday; some pages leave it to the ticket shop, which is not read.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { eventPages, type Address } from "../lib/events";
import listPages from "./listPages";

const part = z.string().regex(/^[a-z0-9-]+$/);
const first = (key: keyof Address) => ({ from: listPages.name, pick: (r: { paths: string[] }) => eventPages(r.paths)[0]?.[key] });

export default defineOperation({
  name: "GET /:kind/:place/:section/:page",
  effect: "read",
  rest: { method: "GET", path: "/:kind/:place/:section/:page" },
  html: {
    fields: {
      title: "h1",
      lead: ".hero__article__text p",
      crumbs: { css: ".breadcrumb .breadcrumb-item", all: true } /* Vigirbyenpuls, Svømmehaller, Badeanstalten Spanien, … */,
      lines: { css: "#page-content", lines: true },
      labels: { css: ".label", all: true } /* Sidst opdateret: 17. november 2026 */,
      tickets: { css: '#page-content a[href*="computicket.dk"]', attr: "href" },
    },
  },
  variables: z.object({ kind: part, place: part, section: part, page: part }),
  response: z.object({
    title: z.string().min(1),
    lead: z.string().nullable(),
    crumbs: z.array(z.string()).min(3),
    lines: z.array(z.string()).min(1),
    labels: z.array(z.string()),
    tickets: z.string().nullable(),
  }),
  needs: { kind: first("kind"), place: first("place"), section: first("section"), page: first("page") },
});
