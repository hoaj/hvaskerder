// A hall's page of opening hours, server-rendered and read with a plain GET, no Capture: the days it is closed or closes
// early, so that a weekly event is not put on one of them.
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
