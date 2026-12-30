// From captures/event-list/GET-id-registration-config.shape.json: an event's registration form. Each form lists its
// contests (the distances) with their start, in the event's own zone with its offset, and the entry fee per sign-up
// window. An event that takes no sign-ups here has no forms. Allowed by robots.txt.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /:id/registration/config",
  effect: "read",
  rest: { method: "GET", path: "/:id/registration/config", query: () => ({ lang: "en", test: "", sanitize: true }) },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    Registrations: z
      .array(
        z.object({
          Contests: z
            .array(
              z.object({
                Name: z.string(),
                // "2026-12-31T09:00:00+01:00"; "0001-01-01T00:00:00Z" when none is set
                Start: z.string().nullish(),
                EntryFees: z
                  .array(
                    z.object({
                      RegStart: z.string().nullish(),
                      RegEnd: z.string().nullish(),
                      Fee: z.number(),
                      Currency: z.string().nullish(),
                    }),
                  )
                  .nullish(),
                // -1: no limit
                SlotsLeft: z.number().nullish(),
              }),
            )
            .nullish(),
        }),
      )
      .nullish(),
  }),
  needs: {
    id: { from: "GET /RREvents/list", pick: (r: { Events?: { id: number }[] | null }[]) => r.flatMap((g) => g.Events ?? [])[0]?.id.toString() },
  },
});
