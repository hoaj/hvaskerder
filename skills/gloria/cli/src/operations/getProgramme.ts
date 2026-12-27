// From captures/event-list/POST-wp-admin-admin-ajax.php.shape.json: the programme page asks the theme's admin-ajax
// action for the full programme, months ahead: a block a film with a column a day. A read, sent as POST.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const showing = z.object({ time: z.string().nullable(), link: z.string().nullable() });
const film = z.object({ title: z.string().nullable(), url: z.string().nullable(), days: z.array(z.object({ label: z.string().nullable(), showings: z.array(showing) })) });

export default defineOperation({
  name: "POST /wp-admin/admin-ajax.php",
  effect: "read",
  rest: { method: "POST", path: "/wp-admin/admin-ajax.php", body: (v) => ({ action: v.action }), bodyType: "form" },
  html: {
    fields: {
      films: {
        each: "div.col-sm-9",
        in: ".subcontent-content",
        fields: {
          title: "h3",
          url: { css: "a", attr: "href" },
          days: {
            each: ".day",
            in: ".d-flex",
            fields: { label: "h4", showings: { each: ".grid-item", in: ".time-grid", fields: { time: ":scope", link: { css: "a", attr: "href" } } } },
          },
        },
      },
    },
  },
  variables: z.object({ action: z.literal("gloria_get_full_content_ajax_call") }),
  response: z.object({ films: z.array(film) }).superRefine((page, ctx) => {
    // The cinema always has a programme: no film with a showing is a changed layout, never an empty one.
    if (!page.films.some((f) => f.title && f.days.some((d) => d.showings.length > 0))) {
      ctx.addIssue({ code: "custom", path: ["films"], message: "no film in the programme has a title and a showing" });
    }
  }),
  needs: { action: { value: "gloria_get_full_content_ajax_call" } },
});
