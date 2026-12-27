// From captures/event-list/GET-cms_page_291.shape.json: the cinema's events page, server-rendered, with one block per
// film and day, many months ahead. A special event's button has a word and a line of its own; an ordinary one has neither.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { toRows } from "../lib/events";

const film = z.object({
  title: z.string().nullable(),
  page: z.string().nullable() /* /movie_details/16227_date=2027-01-04/cat=5#synopsis */,
  showings: z.array(
    z.object({
      ticket: z.string().nullable() /* the link to its tickets, which ends with the showing's number */,
      label: z.string().nullable() /* Slow Sunday */,
      clock: z.string().nullable() /* Slow Su... 15:00 */,
      text: z.string().nullable(),
    }),
  ),
});

export default defineOperation({
  name: "GET /cms_page_291",
  effect: "read",
  rest: { method: "GET", path: "/cms_page_291" },
  html: {
    fields: {
      films: {
        each: ".film-wrap-item",
        in: "main.filmtainer",
        fields: {
          title: "h5",
          page: { css: 'a[href*="_date=2"]', attr: "href" },
          showings: {
            each: ".row:has(> .colFilmTimes), .filmtimesTopRow > :has(.btn-filmtime)",
            in: ".sidebytimes",
            fields: {
              ticket: { css: "a", attr: "href" },
              label: { css: ".btn-filmtime", attr: "title" },
              clock: ".btn-filmtime",
              text: ".specialeventtxtInside",
            },
          },
        },
      },
    },
  },
  variables: z.object({}),
  response: z.object({ films: z.array(film) }).superRefine((page, ctx) => {
    // Films none of which can be read are a changed layout.
    if (page.films.length > 0 && !page.films.some((f) => toRows(f, "aarhus") !== null)) {
      ctx.addIssue({ code: "custom", path: ["films"], message: "no film on the events page has a title, a date and a start" });
    }
  }),
});
