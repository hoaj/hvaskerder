// From captures/event-list/GET-program-historie-historie-id.shape.json: the same page for a subject inside another, as sundhed-og-psykologi/sundhed.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { pageOf } from "../lib/events";

export default defineOperation({
  name: "GET /program/:area/:subject/:slug",
  effect: "read",
  rest: { method: "GET", path: "/program/:area/:subject/:slug" },
  html: { fields: { text: { css: ".course-page .prose", lines: true } } },
  variables: z.object({ area: z.string().min(1), subject: z.string().min(1), slug: z.string().min(1) }),
  response: z.object({ text: z.array(z.string()) }),
  needs: {
    area: { from: "GET /program", pick: (r: { cards: { url: string }[] }) => r.cards.map((c) => pageOf(c.url)).find((p) => p?.area)?.area },
    subject: { from: "GET /program", pick: (r: { cards: { url: string }[] }) => r.cards.map((c) => pageOf(c.url)).find((p) => p?.area)?.subject },
    slug: { from: "GET /program", pick: (r: { cards: { url: string }[] }) => r.cards.map((c) => pageOf(c.url)).find((p) => p?.area)?.slug },
  },
});
