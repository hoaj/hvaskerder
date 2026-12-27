// From captures/event-list/GET-api-shop-product-id-id.shape.json: what a lecture's own page reads. Only here are the hall
// with its address, the students' price and the whole text. An id the site does not know is answered 204, with nothing.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { sample } from "./listProducts";

const location = z.object({
  name: z.string().nullable(),
  address: z.string().nullable(),
  postalCode: z.number().nullable(),
  city: z.string().nullable(),
});

export default defineOperation({
  name: "GET /api/shop/product/1/:id",
  effect: "read",
  rest: { method: "GET", path: "/api/shop/product/1/:id" },
  variables: z.object({ id: z.number().int() }),
  response: z.object({
    description: z.string().nullable() /* HTML */,
    note: z.string().nullable(),
    priceSummary: z.string().nullable() /* the price in words, shown instead of `prices` */,
    prices: z.array(z.object({ type: z.string() /* Normal, Student */, description: z.string(), value: z.string() /* 1.600,00 kr. */ })),
    courses: z.array(z.object({ available: z.number() /* seats */, events: z.array(z.object({ location: location.nullable() })) })).min(1),
  }),
  needs: { id: { from: "POST /api/shop/products", pick: sample } },
});
