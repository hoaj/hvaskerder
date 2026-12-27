// From captures/event-list/GET-pages-aktiviteter-id.html.shape.json: an activity's own page, linked from the calendar. Only
// its text is read; the calendar has the rest.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { pageOf, type Entry } from "../lib/events";

export default defineOperation({
  name: "GET /pages/aktiviteter/:id.html",
  effect: "read",
  rest: { method: "GET", path: "/pages/aktiviteter/:id.html" },
  html: { fields: { intro: ".detail-intro", paragraphs: { css: ".detail-description p", all: true } } },
  variables: z.object({ id: z.string().regex(/^[a-z0-9-]+$/) }),
  response: z.object({ intro: z.string().nullable(), paragraphs: z.array(z.string()).min(1) }),
  needs: { id: { from: "GET /pages/aktiviteter/aktiviteter.js", pick: (r: { entries: Entry[] }) => r.entries.map(pageOf).find(Boolean) } },
});
