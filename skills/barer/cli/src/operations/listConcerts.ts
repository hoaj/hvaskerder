// Café Smagløs's list of concerts, server-rendered by Squarespace: a plain GET of the page, no Capture. It holds every
// coming concert, then the latest past ones, each with its text, so no concert's own page is read, nor the site's JSON or
// iCal formats, which robots.txt disallows.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { concertRow } from "../lib/rows";

export default defineOperation({
  name: "GET /koncerter",
  effect: "read",
  rest: { method: "GET", path: "/koncerter" },
  html: {
    fields: {
      cards: {
        each: "article.eventlist-event",
        in: ".sqs-events-collection-list",
        fields: {
          href: { css: "a.eventlist-title-link", attr: "href" },
          title: "a.eventlist-title-link",
          // holds the start and the end in UTC; the clocks shown are 12-hour ones
          calendarLink: { css: "a.eventlist-meta-export-google", attr: "href" },
          lines: { css: ".eventlist-description", lines: true },
        },
      },
    },
  },
  variables: z.object({}),
  response: z.object({ cards: z.array(z.object({ href: z.string().nullable(), title: z.string().nullable(), calendarLink: z.string().nullable(), lines: z.array(z.string()).nullable() })) }).superRefine((page, ctx) => {
    // The list always has past concerts too, so no readable card at all is a changed layout.
    if (!page.cards.some((c) => concertRow(c))) ctx.addIssue({ code: "custom", path: ["cards"], message: "no card in the list of concerts has a link, a title and a start" });
  }),
});
