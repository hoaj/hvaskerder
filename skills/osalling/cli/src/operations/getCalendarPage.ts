// From captures/event-list/GET-dagskalender.shape.json: the programme's page, which holds nothing but a link to the file.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { programmesOf } from "../lib/events";

export default defineOperation({
  name: "GET /dagskalender",
  effect: "read",
  rest: { method: "GET", path: "/dagskalender" },
  html: { fields: { links: { css: "main a[href]", attr: "href", all: true } } },
  variables: z.object({}),
  response: z.object({ links: z.array(z.string()).refine((l) => programmesOf(l).length > 0, "no programme is linked") }),
  needs: {},
});
