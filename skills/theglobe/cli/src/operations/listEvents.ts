// From captures/event-list/GET-events.shape.json: the events page, server-rendered by WordPress, with everything upcoming
// on one page. `show` is the page's own filter: 82 Events, 80 Live Music (79 is Sports, the matches on the pub's screens).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { withDates } from "../lib/events";

// The number each filter's link in the bar has.
const SHOW: Record<string, string> = { "Live Music": "?show=80", Events: "?show=82" };

const event = z.object({
  month: z.string().nullable() /* 2027 January, on the first of a month; the year only when it is not this one */,
  day: z.string().nullable() /* January 7thThursday, on the first of a day */,
  weekday: z.string().nullable(),
  title: z.string().nullable(),
  time: z.string().nullable() /* 19:15 */,
  text: z.array(z.string()).nullable(),
});

export default defineOperation({
  name: "GET /events/",
  effect: "read",
  rest: { method: "GET", path: "/events/", query: (v) => ({ show: v.show }) },
  html: {
    fields: {
      filter: "#filter-listed-items .list-filter.current-item",
      links: { each: "#filter-listed-items .list-filter a", fields: { text: ":scope", href: { css: ":scope", attr: "href" } } },
      none: "#page-list-all-events .widget-inside > p",
      events: {
        each: ".globe-item.event",
        in: "#page-list-all-events .widget-inside",
        fields: {
          month: ".month-label",
          day: ".day-label",
          weekday: ".day-label .pull-right",
          title: ".globe-item-header:not(.month-label):not(.day-label)",
          time: ".globe-item-meta .starts .time",
          text: { css: ".globe-item-description", lines: true },
        },
      },
    },
  },
  variables: z.object({ show: z.enum(["80", "82"]) }),
  needs: { show: { value: "82" } },
  response: z
    // The filter the page says it shows: a number the site no longer knows would else read as an empty list.
    // It is null when nothing is coming up under it: the bar then leaves the filter out.
    .object({
      filter: z.enum(["Events", "Live Music"]).nullable(),
      links: z.array(z.object({ text: z.string().nullable(), href: z.string().nullable() })),
      none: z.string().nullable() /* No events found. */,
      events: z.array(event),
    })
    .superRefine((page, ctx) => {
      // "No events found." is an empty list; items none of which has a day and a title, or a list with no times at all, are a changed layout.
      const { events, filter, links } = page;
      if (events.length === 0 && page.none !== "No events found.") {
        ctx.addIssue({ code: "custom", path: ["events"], message: "the page lists no events and does not say there are none" });
      }
      // With no current filter: the list must be empty, and each filter in the bar have a name and number we know, so that
      // one which was renumbered or renamed is not read as empty. Sports, the matches, is never read: any number will do.
      const known = links.every(({ text, href }) => text === "All" || text === "Sports" || (text !== null && SHOW[text] !== undefined && href?.endsWith(SHOW[text])));
      if (filter === null && !(events.length === 0 && links.some((l) => l.text === "All") && known)) {
        ctx.addIssue({ code: "custom", path: ["filter"], message: "the page shows no current filter, and is not a plain empty list" });
      }
      const readable = withDates(events, new Date().toISOString().slice(0, 10)).some((e) => e.date && e.entry.title);
      if (events.length > 0 && (!readable || (events.length > 2 && !events.some((e) => e.time)))) {
        ctx.addIssue({ code: "custom", path: ["events"], message: "the events on the page have no day, title or time" });
      }
    }),
});
