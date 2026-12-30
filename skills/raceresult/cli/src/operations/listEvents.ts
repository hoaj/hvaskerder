// From captures/event-list/GET-RREvents-list.shape.json: the event calendar's list, as its map view asks it, for one
// box of the map and one period. Each event has its first and last day, its town, its sport and the distances it
// offers; neither a start time nor an address (the event's own page and registration form have them). The point is
// often only the town's. robots.txt disallows /RREvents: the maintainer chose to read it anyway (one call per run).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineOperation({
  name: "GET /RREvents/list",
  effect: "read",
  rest: {
    method: "GET",
    path: "/RREvents/list",
    query: (v) => ({ dateFrom: v.dateFrom, dateTo: v.dateTo, modes: "map", limit: v.limit, bounds: v.bounds, lang: "en", geoLocation: "IP", group: 0, user: 0, userID: 0 }),
  },
  variables: z.object({
    // west,south,east,north
    bounds: z.string().regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/),
    dateFrom: isoDate.optional(),
    dateTo: isoDate.optional(),
    limit: z.number().int().min(1).max(200).default(200),
  }),
  response: z.array(
    z.object({
      HasMore: z.boolean(),
      Events: z
        .array(
          z.object({
            id: z.number().int().positive(),
            name: z.string().min(1),
            eventTypeName: z.string().nullish(),
            dateFrom: isoDate,
            dateTo: isoDate.nullish(),
            location: z.string().nullish(),
            countryCode: z.string().nullish(),
            distances: z.string().nullish(),
          }),
        )
        .nullish(),
    }),
  ),
  needs: { bounds: { value: "12.42,55.58,12.77,55.75" } },
});
