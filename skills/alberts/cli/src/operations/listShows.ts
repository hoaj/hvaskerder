// From captures/event-list/GET-stand-up.shape.json: the bar's stand-up page, server-rendered. Its ld+json lists the shows
// of about the next two weeks, one per evening, by the weekly rule alone; a break is told only in the page's text.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { isShow, toRow } from "../lib/events";

const text = z.string().nullish();
const item = z.object({
  "@type": z.union([z.string(), z.array(z.string())]) /* ComedyEvent; also the bar, the page, its questions */,
  name: text /* English Open Mic – Alberts, Aarhus */,
  description: text,
  startDate: text /* 2027-01-04T20:00:00+01:00 */,
  endDate: text,
  eventStatus: text /* https://schema.org/EventScheduled */,
  url: text,
  offers: z.object({ price: z.union([z.number(), z.string()]).nullish(), availability: text /* https://schema.org/InStock */ }).nullish(),
  geo: z.object({ latitude: z.number(), longitude: z.number() }).nullish() /* the bar's */,
});

export default defineOperation({
  name: "GET /stand-up/",
  effect: "read",
  rest: { method: "GET", path: "/stand-up/" },
  html: {
    fields: {
      data: { css: 'script[type="application/ld+json"]', json: true },
      lines: { css: "body", lines: true } /* the whole page: a word of a closing day may stand above or below it */,
    },
  },
  variables: z.object({}),
  response: z
    .object({ data: z.object({ "@graph": z.array(item) }), lines: z.array(z.string()).min(1) })
    .superRefine((page, ctx) => {
      // Shows none of which can be read are a changed layout.
      const shows = page.data["@graph"].filter(isShow);
      if (shows.length > 0 && !shows.some((s) => toRow(s) !== null)) {
        ctx.addIssue({ code: "custom", path: ["data"], message: "no show on the page has a name and a start" });
      }
    }),
});
