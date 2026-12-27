// From captures/event-list/GET-kalender.shape.json: the calendar page is server-rendered by Nuxt and carries every coming date
// as data too, in script#__NUXT_DATA__. The HTML shows only the first weeks of them, behind a button that loads more.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { findObject, pageData } from "../lib/nuxt";

const event = z.object({
  id: z.number(),
  name: z.string().min(1),
  formattedDateTime: z.string() /* 2027-01-06T18:00:00, Copenhagen's time; dateTime has a Z on some of the same hours */,
  description: z.string().nullish() /* as HTML */,
  collection: z.string().min(1) /* Gratis Omvisninger, Davids Bazar */,
  url: z.string().min(1) /* /gratis-omvisninger/<slug> */,
  requestFreeTourUrl: z.string().nullish() /* where a place on a free tour is reserved */,
});
/** The museum's own address, from the foot of the page. */
const contact = z.object({ companyName: z.string().min(1), streetName: z.string().min(1), streetNumber: z.string().min(1), zipPostalCode: z.string().min(1), city: z.string().min(1) });
const calendar = z.object({ days: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}T/), z.object({ calendarEvents: z.array(event) })), contact });

export default defineOperation({
  name: "GET /kalender",
  effect: "read",
  rest: { method: "GET", path: "/kalender" },
  html: { fields: { data: { css: "script#__NUXT_DATA__", json: true } } },
  variables: z.object({}),
  response: z.object({ data: z.array(z.unknown()) }).transform((page, ctx) => {
    // The page's data has two answers: the page's own texts, under "page:<path>", and the calendar, under a key that changes.
    const days = Object.entries(pageData(page.data) ?? {}).filter(([key]) => !key.startsWith("page:")).map(([, value]) => value)[0];
    const parsed = calendar.safeParse({ days, contact: findObject(page.data, ["companyName", "streetName", "streetNumber", "zipPostalCode", "city"]) });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) ctx.addIssue({ code: "custom", path: ["calendar", ...issue.path], message: issue.message });
      return z.NEVER;
    }
    return { events: Object.values(parsed.data.days).flatMap((d) => d.calendarEvents), contact: parsed.data.contact };
  }),
});
