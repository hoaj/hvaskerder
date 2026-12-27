// From captures/event-list/GET-aktiviteter-og-kurser-kommune-aarhus-aarhus-id.shape.json: an activity's own page. Only here
// are its hours, its place, its prices and its sign-up. Each block is lines of a heading and what stands under it.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { partsOf } from "../lib/events";

const text = z.string().nullable();

export default defineOperation({
  name: "GET /aktiviteter-og-kurser/kommune/:municipality/:branch/:activity",
  effect: "read",
  rest: { method: "GET", path: "/aktiviteter-og-kurser/kommune/:municipality/:branch/:activity" },
  html: {
    fields: {
      title: ".page-headline h1",
      lead: { css: ".page-headline .a-manchet", lines: true },
      signUp: ".activity .box-unfold",
      signUpUrl: { css: ".activity .box-unfold a", attr: "href" },
      details: { css: ".activity .deals-view__details", lines: true },
      article: { css: ".activity .deals-view__article__content", lines: true },
    },
  },
  variables: z.object({ municipality: z.string().min(1), branch: z.string().min(1), activity: z.string().min(1) }),
  response: z.object({ title: z.string().min(1), lead: z.array(z.string()), signUp: text, signUpUrl: text, details: z.array(z.string()).min(1), article: z.array(z.string()) }),
  needs: Object.fromEntries(
    (["municipality", "branch", "activity"] as const).map((key) => [
      key,
      { from: "GET /lokalafdelinger/:branch/aktiviteter-og-kurser", pick: (r: { cards: { path: string | null }[] }) => r.cards.map((c) => partsOf(c.path)).find(Boolean)?.[key] },
    ]),
  ),
});
