// From captures/event-list/GET-root.shape.json: the front page, server-rendered by WordPress, carries the whole
// programme: a block a film with a table of its showings, each with its day and ticket link in data attributes.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const text = z.string().nullable();
const showing = z.object({ day: text, time: text, friendsOnly: text, buy: text, reserve: text });
const film = z.object({ title: text, url: text, showings: z.array(showing) });

export default defineOperation({
  name: "GET /",
  effect: "read",
  rest: { method: "GET", path: "/" },
  html: {
    fields: {
      films: {
        each: ".movie-item",
        in: "#program",
        fields: {
          title: ".movie-title",
          url: { css: ".movie-title", attr: "href" },
          showings: {
            each: ".ticket",
            in: ".movie-data",
            fields: {
              day: { css: ":scope", attr: "data-day" },
              time: ":scope",
              friendsOnly: { css: ":scope", attr: "data-friendsonly" },
              buy: { css: ":scope", attr: "data-buy-link" },
              reserve: { css: ":scope", attr: "data-reserve-link" },
            },
          },
        },
      },
    },
  },
  variables: z.object({}),
  response: z.object({ films: z.array(film) }).superRefine((page, ctx) => {
    // The cinema always has a programme: no film with a showing is a changed layout, never an empty one.
    if (!page.films.some((f) => f.title && f.showings.some((s) => s.day))) {
      ctx.addIssue({ code: "custom", path: ["films"], message: "no film on the page has a title and a showing with a day" });
    }
  }),
});
