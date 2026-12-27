// What starts in a period, a page at a time: from the API's documentation (https://api.detskeriaarhus.dk/api/v2/docs) and
// the payload contract in its source (https://github.com/itk-dev/event-database-api, tests/schemas/contract.schema.json).
//
// `occurrences`, not the `daily_occurrences` the municipality's own pages ask for: those repeat an exhibition every day it
// is open. Of several filters on `start` the API silently uses the first alone, so a period is one `start[between]`, whose
// ends are not in it.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { dayBefore } from "../lib/events";

const text = z.string().nullish();

export const occurrence = z.object({
  entityId: z.number(),
  start: z.string() /* 2027-01-13T19:00:00+01:00 */,
  end: z.string(),
  ticketPriceRange: text /* free text: "Gratis", "125 kr.", "100-200", "0" */,
  status: text,
  event: z.object({
    entityId: z.number(),
    title: z.string(),
    excerpt: text,
    description: text /* HTML */,
    ticketUrl: text,
    publicAccess: z.boolean(),
    organizer: z.object({ name: text }).nullish(),
    tags: z.array(z.string()),
    location: z
      .object({ name: text, street: text, city: text, postalCode: text, coordinates: z.array(z.number().nullable()).nullish() /* latitude, longitude */ })
      .nullish(),
  }),
});

export const PAGE = 50; // the most it gives

export default defineOperation({
  name: "GET /api/v2/occurrences",
  effect: "read",
  rest: {
    method: "GET",
    path: "/api/v2/occurrences",
    query: (v) => {
      const from = v.from ?? new Date().toISOString().slice(0, 10);
      // Midnight in Copenhagen is 22:00 or 23:00 UTC: this holds all of both days, and the command keeps the days asked for.
      return { "start[between]": `${dayBefore(from)}T21:59:59Z..${v.to ?? from}T23:00:00Z`, itemsPerPage: PAGE, page: v.page ?? 1 };
    },
  },
  variables: z.object({ from: z.string().optional(), to: z.string().optional(), page: z.number().optional() }),
  response: z.object({ "hydra:member": z.array(occurrence), "hydra:totalItems": z.number() }),
});
