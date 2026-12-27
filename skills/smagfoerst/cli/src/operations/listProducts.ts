// From captures/event-list/GET-wp-json-wc-store-v1-products.shape.json: the shop's public product list (WooCommerce's Store
// API), searched by name. A tasting is a product named by its date: "Champagnesmagning d. 27. marts 2027".
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { TASTINGS, dateIn, textLines } from "../lib/events";

export default defineOperation({
  name: "GET /wp-json/wc/store/v1/products",
  effect: "read",
  rest: { method: "GET", path: "/wp-json/wc/store/v1/products", query: (v) => ({ search: v.search, per_page: v.per_page, page: v.page }) },
  variables: z.object({ search: z.string().min(1), per_page: z.string(), page: z.string() }),
  response: z
    .array(
      z.object({
        id: z.number(),
        name: z.string() /* HTML entities in it */,
        permalink: z.string().min(1),
        description: z.string() /* HTML: a line with the hours, one with the place, then the text */,
        prices: z.object({ price: z.string() /* in øre: 41500 */, currency_minor_unit: z.number() }),
        is_in_stock: z.boolean(),
        categories: z.array(z.object({ slug: z.string() })),
      }),
    )
    .superRefine((products, ctx) => {
      const tastings = products.filter((p) => p.categories.some((c) => c.slug === TASTINGS));
      // Tastings none of which has a date in its name are a changed shop.
      if (tastings.length > 0 && !tastings.some((p) => dateIn(textLines(p.name).join(" ")))) {
        ctx.addIssue({ code: "custom", path: [], message: "no tasting has a date in its name" });
      }
    }),
  needs: { search: { value: String(new Date().getFullYear()) }, per_page: { value: "100" }, page: { value: "1" } },
});
