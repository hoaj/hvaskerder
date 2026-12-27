// From captures/event-list/GET-kalender.shape.json: the calendar's page. It holds no events, only the token its script
// sends along when it asks for them (listEvents).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /kalender/",
  effect: "read",
  rest: { method: "GET", path: "/kalender/" },
  html: { fields: { params: { css: "script", jsVar: "evo_general_params" } } },
  variables: z.object({}),
  response: z.object({ params: z.object({ n: z.string().min(1) }) }),
});
