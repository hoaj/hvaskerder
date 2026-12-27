// From captures/event-list/GET-det-sker.shape.json: what is on, what is coming and what has been, one link per date.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { whenOf } from "../lib/events";

export default defineOperation({
  name: "GET /det-sker",
  effect: "read",
  rest: { method: "GET", path: "/det-sker" },
  html: {
    fields: {
      events: {
        each: '.list__container li > a[href^="/det-sker/"]',
        in: "#main-content",
        fields: { url: { css: ":scope", attr: "href" }, tag: ".exhibition__tag", title: ".exhibition__title", when: ".exhibition__date" },
      },
    },
  },
  variables: z.object({}),
  response: z
    .object({
      events: z.array(
        z.object({
          url: z.string() /* /det-sker/<slug>, the same for each date of one tour */,
          tag: z.string().nullable() /* Omvisning, Foredrag, Workshop, Arrangement */,
          title: z.string().min(1),
          when: z.string().nullable() /* 3. januar 2027, 14.00 - 14.45 */,
        }),
      ),
    })
    .superRefine((page, ctx) => {
      // The list keeps what has been, so it is never empty.
      if (!page.events.some((e) => whenOf(e.when))) ctx.addIssue({ code: "custom", path: ["events"], message: "no event in the list has a day" });
    }),
});
