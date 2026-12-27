// From captures/event-list/GET-lokalafdelinger-egebjerg-aktiviteter-og-kurser.shape.json: every activity of a local branch
// on one page, soonest first, with how many there are. What is over is not listed.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const text = z.string().nullable();

export default defineOperation({
  name: "GET /lokalafdelinger/:branch/aktiviteter-og-kurser",
  effect: "read",
  rest: { method: "GET", path: "/lokalafdelinger/:branch/aktiviteter-og-kurser" },
  html: {
    fields: {
      total: ".js-activity-result-amount",
      cards: {
        in: "ul.js-activity-result-list",
        each: "li.o-list-cards__item",
        fields: {
          path: { css: "a.o-list-card", attr: "href" },
          category: ".o-list-card__label",
          title: ".o-list-card__heading",
          // the branch, who may come, and when
          info: { css: ".o-list-card__info-text", all: true },
          text: ".o-list-card__description",
        },
      },
    },
  },
  variables: z.object({ branch: z.string().min(1) }),
  response: z.object({
    total: z.string().regex(/^\d+$/),
    cards: z.array(z.object({ path: text, category: text, title: text, info: z.array(z.string()), text })),
  }),
  needs: { branch: { value: "aarhus" } },
});
