// From captures/event-list/POST-api-guest-v3-available-products-calendar.shape.json: the days of a period on which a shop
// has something, each with the ids of its products. Only a read, though it is sent as a POST. A period may cross months.
// It may name a product that has no session that day after all (listSessions says).
import { z } from "zod";
import { mapOf } from "../lib/map";
import { defineOperation } from "../runtime/operation";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

export default defineOperation({
  name: "POST /api/guest/v3/available-products/calendar",
  effect: "read",
  rest: { method: "POST", path: "/api/guest/v3/available-products/calendar", body: (v) => ({ key: v.key, fromDate: v.fromDate, toDate: v.toDate }) },
  variables: z.object({ key: z.string().min(1), fromDate: isoDate, toDate: isoDate }),
  response: z.object({ data: mapOf(z.object({ products: z.array(z.number()) })) }).superRefine(({ data }, ctx) => {
    if (Object.keys(data).some((d) => !isoDate.safeParse(d).success)) ctx.addIssue({ code: "custom", path: ["data"], message: "a day is not named by its date" });
  }),
  needs: { key: { from: "GET /api/guest/v3/widgets/:id", pick: (r) => r.data.key }, fromDate: { value: day(1) }, toDate: { value: day(14) } },
});
