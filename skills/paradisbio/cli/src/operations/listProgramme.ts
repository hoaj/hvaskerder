// Park Bio's programme of a day, on its own website: another host than Øst for Paradis's (`host`), read with a plain GET, no
// Capture. The page is server-rendered by the same ticket system, so a film has the same markup as on Øst for Paradis's
// events page. It also has every day with a showing, months ahead, so only those are asked for.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { today } from "../lib/events";
import { ORIGIN, showingsOf } from "../lib/programme";

const text = z.string().nullable();
const film = z.object({
  title: text,
  page: text /* /movie_details/6155_date=all_dage */,
  showings: z.array(
    z.object({
      ticket: text /* the link to its tickets, which ends with the showing's number */,
      label: text /* Forpremiere */,
      clock: text /* Forprem... 16:45 */,
      text,
      classes: text /* btn-filmtime show_category category_id_12 sal darker */,
      closed: text /* inactive notforsale */,
    }),
  ),
});

export default defineOperation({
  name: "GET /next_day_programme_date/:date",
  effect: "read",
  host: { origin: ORIGIN, headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" } },
  rest: { method: "GET", path: "/next_day_programme_date/:date" },
  html: {
    fields: {
      day: { css: "input#currentDateControl", attr: "value" },
      days: { css: '#dateSelectList [data-is-all-days="false"]', attr: "data-is-date", all: true },
      groups: {
        each: ".colorbox-filter-item-cat",
        in: "#filmCategoriesColors",
        fields: { id: { css: ":scope", attr: "data-category-id" }, name: "span" },
      },
      films: {
        each: ".film-wrap-item",
        in: "main.filmtainer",
        fields: {
          title: "h5",
          page: { css: 'a[href^="/movie_details/"]', attr: "href" },
          showings: {
            each: ".row:has(> .colFilmTimes), .filmtimesTopRow > :has(.btn-filmtime)",
            in: ".sidebytimes",
            fields: {
              ticket: { css: "a", attr: "href" },
              label: { css: ".btn-filmtime", attr: "title" },
              clock: ".btn-filmtime",
              text: ".specialeventtxtInside",
              classes: { css: ".btn-filmtime", attr: "class" },
              closed: { css: ".notforsale", attr: "class" },
            },
          },
        },
      },
    },
  },
  variables: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  response: z
    .object({
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
      groups: z.array(z.object({ id: text, name: text })),
      films: z.array(film),
    })
    .superRefine((page, ctx) => {
      // Films but no day they are on, or several films none of which can be read, are a changed layout. One alone is counted as unreadable: many days have a single film.
      if (page.films.length > 0 && page.days.length === 0) {
        ctx.addIssue({ code: "custom", path: ["days"], message: "the page has films, but no day with a showing" });
      }
      if (page.films.length > 1 && showingsOf(page).unreadable === page.films.length) {
        ctx.addIssue({ code: "custom", path: ["films"], message: "no film of the day has a title, a page and a start" });
      }
    }),
  needs: { date: { value: today() } },
});
