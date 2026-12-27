// From captures/event-list/GET-api-guest-v3-available-products.shape.json: all that a shop sells, each with names, text,
// price and lengths, but no dates. `addon: "0"` leaves out the extras (a towel, a drink), as the widget does.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const text = z.object({ da: z.string().nullish() }).nullish();
const product = z.object({
  id: z.number(),
  name: z.string() /* the shop's own word for it, "GUS_…" */,
  displayName: text,
  description: text,
  prices: z.array(z.object({ price: z.number() })),
  durations: z.array(z.object({ id: z.number(), lengthInSeconds: z.number() })),
  // The fewest places one booking takes: 4 for a private event.
  minimumQuantityPerStartTime: z.number(),
});

export default defineOperation({
  name: "GET /api/guest/v3/available-products",
  effect: "read",
  rest: { method: "GET", path: "/api/guest/v3/available-products", query: (v) => ({ key: v.key, addon: v.addon }) },
  variables: z.object({ key: z.string().min(1), addon: z.string() }),
  response: z.array(product).min(1),
  needs: { key: { from: "GET /api/guest/v3/widgets/:id", pick: (r) => r.data.key }, addon: { value: "0" } },
});
