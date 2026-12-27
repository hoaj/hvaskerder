// From captures/event-list/GET-program-id-id.shape.json: a talk's own page, for its text; the list has the rest.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { pageOf } from "../lib/events";

export default defineOperation({
  name: "GET /program/:subject/:slug",
  effect: "read",
  rest: { method: "GET", path: "/program/:subject/:slug" },
  html: { fields: { text: { css: ".course-page .prose", lines: true } } },
  variables: z.object({ subject: z.string().min(1), slug: z.string().min(1) }),
  response: z.object({ text: z.array(z.string()) }),
  needs: {
    subject: { from: "GET /program", pick: (r: { cards: { url: string }[] }) => r.cards.map((c) => pageOf(c.url)).find((p) => p && !p.area)?.subject },
    slug: { from: "GET /program", pick: (r: { cards: { url: string }[] }) => r.cards.map((c) => pageOf(c.url)).find((p) => p && !p.area)?.slug },
  },
});
