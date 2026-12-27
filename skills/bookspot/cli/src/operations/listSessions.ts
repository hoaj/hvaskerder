// From captures/event-list/POST-api-guest-v3-available-products-calendar-id.shape.json: the sessions of some of a shop's
// products on one day. Only a read, though it is sent as a POST. `soldOutStartTimes` has the starts that are sold out, by
// product and length; a shop without waiting lists (Havgus) gets none, and a session there that sells out is just gone.
import { z } from "zod";
import { mapOf } from "../lib/map";
import { defineOperation } from "../runtime/operation";

const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

export default defineOperation({
  name: "POST /api/guest/v3/available-products/calendar/:date",
  effect: "read",
  rest: { method: "POST", path: "/api/guest/v3/available-products/calendar/:date", body: (v) => ({ key: v.key, products: v.products }) },
  variables: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), key: z.string().min(1), products: z.array(z.number()).min(1) }),
  response: z.object({
    data: z.object({
      products: z.array(
        z.object({
          rentalProductId: z.number(),
          availabilities: z.array(
            z.object({
              startDateTime: z.string() /* 2027-01-06T17:00:00+01:00 */,
              durations: z.array(z.object({ durationId: z.number(), availability: z.number() })).min(1),
            }),
          ),
        }),
      ),
      soldOutStartTimes: mapOf(mapOf(z.array(z.string()))) /* { "<product>": { "<length>": ["17:00"] } } */,
    }),
  }),
  needs: {
    key: { from: "GET /api/guest/v3/widgets/:id", pick: (r) => r.data.key },
    // A day the shop has something on, or any day and product: the answer is then empty.
    date: { from: "POST /api/guest/v3/available-products/calendar", pick: (r) => Object.keys(r.data)[0] ?? tomorrow() },
    products: { from: "POST /api/guest/v3/available-products/calendar", pick: (r) => Object.values(r.data as Record<string, { products: number[] }>)[0]?.products ?? [1] },
  },
});
