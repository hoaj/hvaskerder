// From captures/event-list/GET-alle-arrangementer.shape.json: the calendar's list, 20 dates a page. The site keeps the
// events that have a date in the period, and shows each of them on every one of its dates, also those outside it.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const item = z.object({
  id: z.string().min(1) /* occurrence-id */,
  from: z.string().min(1) /* data-from-time, 2027-01-02: the start in UTC */,
  to: z.string().min(1),
  title: z.string().min(1) /* "Aflyst: …" when cancelled */,
  url: z.string().min(1) /* /det-sker/<slug> */,
  categories: z.string().nullable() /* "Børn, Lyd og musik" */,
  teaser: z.string().nullable(),
  dates: z.array(z.string()) /* "Lør. 2. jan. | 13:00 - 16:00", one per date of the event */,
  dateIds: z.array(z.string()),
});

export default defineOperation({
  name: "GET /alle-arrangementer",
  effect: "read",
  rest: { method: "GET", path: "/alle-arrangementer", query: (v) => ({ from: v.from, to: v.to, page: v.page }) },
  html: {
    fields: {
      items: {
        each: ".occurrence-wrapper",
        in: ".views-infinite-scroll-content-wrapper",
        fields: {
          id: { css: ":scope", attr: "occurrence-id" },
          from: { css: ":scope", attr: "data-from-time" },
          to: { css: ":scope", attr: "data-to-time" },
          title: "h5 span",
          url: { css: "a[href]", attr: "href" },
          categories: "p.event-list-item-text:not(.replaceable-date)",
          teaser: "p.text-truncate",
          dates: { css: ".occurrence-dates > span", all: true },
          dateIds: { css: ".occurrence-dates > span", attr: "occurrence-id", all: true },
        },
      },
      next: { css: ".pager a[rel=next]", attr: "href" },
    },
  },
  variables: z.object({ from: z.string().optional(), to: z.string().optional(), page: z.string().optional() }),
  response: z.object({ items: z.array(item), next: z.string().nullable() }).superRefine(({ items }, ctx) => {
    // Each item carries its own date among the event's: without it no item's day and hours can be read.
    if (items.length > 0 && !items.some((i) => i.dateIds.includes(i.id))) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "no item in the list carries its own date" });
    }
  }),
});
