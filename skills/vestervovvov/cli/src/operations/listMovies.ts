// From captures/event-list/GET-api-movies.shape.json: the programme of Vester Vov Vov's ticket app (ebillet's white-label
// app on billet.vestervovvov.dk), as the app asks for it when it opens. One answer holds the cinema with its address, its
// films and all their showings ahead, each with its start, prices and free seats. The app first asks ebillet's SOAP
// service (/systemnative/*.asmx) by POST, which the CLI never needs.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { anyReadable, type Programme } from "../lib/events";

const text = z.string().nullish();
const programme = z.object({
  movies: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      names: z.object({ da: text }).nullish(),
      descriptions: z.object({ da: text }).nullish(),
    }),
  ),
  showtimes: z.array(
    z.object({
      id: z.number(),
      movieId: z.number(),
      dateTime: z.string() /* 2026-12-29T15:45:00+01:00 */,
      type: z.object({ name: text }).nullish() /* "Engelske undertekster", "Vises med danske undertekster", "særarrangementer" */,
      freeSeats: z.number().nullish(),
      minPrice: text /* "100" */,
      maxPrice: text,
    }),
  ),
});

export default defineOperation({
  name: "GET /api/movies",
  effect: "read",
  rest: { method: "GET", path: "/api/movies", query: (v) => ({ organizerIds: v.organizerIds }) },
  variables: z.object({ organizerIds: z.string().regex(/^\d+$/) }),
  response: programme.transform((p, ctx): Programme => {
    // No showings is an empty programme; showings none of which can be read are a changed app.
    if (p.showtimes.length > 0 && !anyReadable(p)) {
      ctx.addIssue({ code: "custom", path: ["showtimes"], message: "no showing has a start and a film the programme names" });
      return z.NEVER;
    }
    return p;
  }),
  needs: { organizerIds: { value: "214" } },
});
