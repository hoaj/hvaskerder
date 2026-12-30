// From captures/event-list/GET-id.shape.json: an event's own page. Its schema.org Event gives the place's address
// (street often missing: only the town) and the organiser; its startDate is a day, with no clock.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /:id/",
  effect: "read",
  rest: { method: "GET", path: "/:id/" },
  html: {
    fields: {
      event: { css: 'script[type="application/ld+json"]:contains("startDate")', json: true },
    },
  },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    event: z.object({
      name: z.string().min(1),
      startDate: z.string().min(1),
      eventStatus: z.string().nullish(),
      location: z
        .object({
          name: z.string().nullish(),
          address: z
            .object({
              streetAddress: z.string().nullish(),
              addressLocality: z.string().nullish(),
              postalCode: z.string().nullish(),
            })
            .nullish(),
        })
        .nullish(),
      organizer: z.object({ name: z.string().nullish() }).nullish(),
    }),
  }),
  needs: {
    id: { from: "GET /RREvents/list", pick: (r: { Events?: { id: number }[] | null }[]) => r.flatMap((g) => g.Events ?? [])[0]?.id.toString() },
  },
});
