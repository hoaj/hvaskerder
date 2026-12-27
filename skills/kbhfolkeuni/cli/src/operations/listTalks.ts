// From captures/event-list/GET-program.shape.json: the programme, 30 cards a page, each with its first and last day, hours, place and price.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /program",
  effect: "read",
  // months 1 to 12 in which a talk or course begins, of whatever year, and none for all; the first page is 0
  rest: { method: "GET", path: "/program", query: (v) => ({ month: v.months, sort: "startdate", p: v.page }) },
  html: {
    fields: {
      count: "#courselist p.h5",
      cards: {
        each: 'a.card[href^="/program/"]',
        in: "#courselist",
        fields: {
          url: { css: ":scope", attr: "href" },
          title: "h3",
          subtitle: ".card-title p",
          label: ".stock-label",
          facts: { css: "ul li", all: true },
        },
      },
    },
  },
  variables: z.object({ months: z.array(z.number().int().min(1).max(12)), page: z.number().int().min(0) }),
  response: z
    .object({
      count: z.string() /* Viser 30 ud af 136 hold; "Viser 0 ud af 0 hold" in a month with none */,
      cards: z.array(
        z.object({
          url: z.string() /* /program/<subject>/<slug> */,
          title: z.string().min(1),
          subtitle: z.string().nullable(),
          label: z.string().nullable() /* Få pladser tilbage, Venteliste */,
          facts: z.array(z.string()).min(1) /* Startdato: tirsdag d. 12. januar 2027 kl. 17:15 - 19:00 */,
        }),
      ),
    })
    .transform((page, ctx) => {
      const [, shown, total] = /^Viser (\d+) ud af (\d+) hold$/.exec(page.count) ?? [];
      if (Number(shown) !== page.cards.length) {
        ctx.addIssue({ code: "custom", path: ["cards"], message: "not as many cards as the page says it shows" });
        return z.NEVER;
      }
      return { total: Number(total), cards: page.cards };
    }),
  needs: { months: { value: [] }, page: { value: 0 } },
});
