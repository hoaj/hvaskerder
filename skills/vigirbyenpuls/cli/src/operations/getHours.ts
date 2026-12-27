// A page of a hall's own, server-rendered and read with a plain GET, no Capture. Its opening hours: the days it is closed or
// closes early, so that a weekly event is not put on one of them, and the ice hall's discos. And the ice hall's prices.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { eventPages, hoursOf, type Hours } from "../lib/events";
import listPages from "./listPages";

const part = z.string().regex(/^[a-z0-9-]+$/);
const first = (key: keyof Hours) => ({ from: listPages.name, pick: (r: { paths: string[] }) => eventPages(r.paths).map((a) => hoursOf(r.paths, a)).find(Boolean)?.[key] });

export default defineOperation({
  name: "GET /:kind/:place/:page",
  effect: "read",
  rest: { method: "GET", path: "/:kind/:place/:page" },
  html: { fields: { lines: { css: "#page-content", lines: true }, labels: { css: ".label", all: true } } },
  variables: z.object({ kind: part, place: part, page: part }),
  response: z.object({ lines: z.array(z.string()).min(1), labels: z.array(z.string()) }),
  needs: { kind: first("kind"), place: first("place"), page: first("page") },
});
