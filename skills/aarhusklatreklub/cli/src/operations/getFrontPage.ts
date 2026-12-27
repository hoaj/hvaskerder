// The club's front page, on its own website: another host than the calendar's (`host`), server-rendered by Squarespace and
// read with a plain GET, no Capture. One part of it, "ÅBEN FREDAG", says who may come, what it costs and when it is off.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { daysOff, FRONT_PAGE, openOf } from "../lib/events";

export default defineOperation({
  name: "GET /",
  effect: "read",
  host: { origin: FRONT_PAGE, headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" } },
  rest: { method: "GET", path: "/" },
  html: { fields: { parts: { each: ".sqs-html-content", in: "main", fields: { lines: { css: ":scope", lines: true } } } } },
  variables: z.object({}),
  response: z.object({ parts: z.array(z.object({ lines: z.array(z.string()) })).min(1) }).transform((page, ctx) => {
    const parts = page.parts.map((p) => p.lines);
    const open = openOf(parts);
    // Without it nothing says that anyone but the members may come.
    if (!open) {
      ctx.addIssue({ code: "custom", path: ["parts"], message: "the front page has no part about the open Friday" });
      return z.NEVER;
    }
    return { open, off: daysOff(parts) };
  }),
});
