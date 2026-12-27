// One of the centre's own pages about what it holds every week: what it is, whether one signs up, and what it costs.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { PAGES } from "../lib/events";

export default defineOperation({
  name: "GET /:page",
  effect: "read",
  rest: { method: "GET", path: "/:page" },
  html: { fields: { lines: { css: "main", lines: true } } },
  variables: z.object({ page: z.enum(PAGES.map((p) => p.page) as [string, ...string[]]) }),
  response: z.object({ lines: z.array(z.string()).min(1) }),
  needs: { page: { value: PAGES[0]!.page } },
});
