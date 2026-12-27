// From captures/event-list/GET-api-guest-v3-widgets-id.shape.json: a shop's booking widget, with the guest key that the
// other calls want. The shop's page names the widget by its id.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /api/guest/v3/widgets/:id",
  effect: "read",
  rest: { method: "GET", path: "/api/guest/v3/widgets/:id" },
  variables: z.object({ id: z.string().regex(/^[0-9a-f-]{36}$/) }),
  response: z.object({ data: z.object({ key: z.string().min(1) }) }),
  needs: { id: { value: "519b85f7-90cc-4788-9ebb-4d64aa598076" } }, // Surf Agency's
});
