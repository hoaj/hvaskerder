// From captures/event-list/GET-v2-cinemateket-Program.shape.json: Cinemateket's whole programme, as its pages on
// www.dfi.dk ask for it from DFI's data service (700 KB, about 400 showings months ahead). Showings, events, films and
// series are objects keyed by their ids; a showing names its event, films and series by id.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { anyReadable, type Program } from "../lib/events";

const text = z.string().nullish();
const program = z.object({
  showtimes: z.record(
    z.string(),
    z.object({
      date: z.string() /* 2027-01-02T11:15:00, Copenhagen's clock, no offset */,
      duration: z.number().nullish() /* minutes */,
      ticketUrl: text,
      eventId: z.number(),
      filmIds: z.array(z.number()).nullish(),
      seriesIds: z.array(z.number()).nullish(),
    }),
  ),
  events: z.record(z.string(), z.object({ title: text, subtitle: text, description: text, aliasId: text })),
  films: z.record(z.string(), z.object({ title: text, description: text })),
  series: z.record(z.string(), z.object({ title: text })),
});

export default defineOperation({
  name: "GET /v2/cinemateket/Program",
  effect: "read",
  rest: { method: "GET", path: "/v2/cinemateket/Program" },
  variables: z.object({}),
  response: program.transform((p, ctx): Program => {
    // No showings is an empty programme; showings none of which can be read are a changed service.
    if (Object.keys(p.showtimes).length > 0 && !anyReadable(p)) {
      ctx.addIssue({ code: "custom", path: ["showtimes"], message: "no showing has a start, a title and a page" });
      return z.NEVER;
    }
    return p;
  }),
});
