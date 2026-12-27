// The half-year's programme: one page of PDF, made by kalendersiden.dk's calendar, that the centre links from /dagskalender.
// The site answers with a redirect to its host for files, which has no robots.txt (404, read 27 December 2026).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { daysOf, programmesOf, wordsOf } from "../lib/events";
import site from "../site";

export default defineOperation({
  name: "GET /s/:file",
  effect: "read",
  rest: { method: "GET", path: "/s/:file" },
  file: { origin: "https://static1.squarespace.com", headers: site.headers! },
  variables: z.object({ file: z.string().regex(/^[^/?#]+\.pdf$/i) }),
  // every day of the half-year, each on its right weekday, or nothing in it is trusted
  response: z
    .instanceof(Uint8Array)
    .transform((bytes) => daysOf(wordsOf(bytes)))
    .refine((days) => days !== null, "no programme with every day of a half-year can be read")
    .transform((days) => days!),
  needs: { file: { from: "GET /dagskalender", pick: (r: { links: string[] }) => programmesOf(r.links)[0] } },
});
