// The site's sitemap, the one list of all its pages, read with a plain GET, no Capture. The events have no list of their
// own: each hall keeps them in a part of its pages.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { eventPages } from "../lib/events";

export default defineOperation({
  name: "GET /sitemapxml",
  effect: "read",
  rest: { method: "GET", path: "/sitemapxml" },
  variables: z.object({}),
  response: z
    .string()
    .transform((xml) => ({ paths: [...xml.matchAll(/<loc>\s*https:\/\/vigirbyenpuls\.dk(\/[a-z0-9/-]*)\s*<\/loc>/g)].map((m) => m[1]!) }))
    .superRefine(({ paths }, ctx) => {
      if (eventPages(paths).length === 0) ctx.addIssue({ code: "custom", path: ["paths"], message: "the sitemap has no page of an event" });
    }),
});
