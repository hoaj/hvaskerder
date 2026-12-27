// From captures/event-list/POST-api-shop-products.shape.json: the search behind the programme's page, sent as POST but only
// a read. `oneTimeEvent` is the page's own filter for what is held once ("1 gang"). The page asks for 18 at a time; one larger
// page is one request instead of 14.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { isStream } from "../lib/events";

export const PAGE_SIZE = 500;

const product = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  urlName: z.string().min(1) /* psykologi-og-sundhed/hjernen-i-topform-2711-170 */,
  areaUrlName: z.string().min(1) /* aarhus, emdrup */,
  categoryName: z.string().nullable(),
  teaser: z.string().nullable(),
  description: z.string().nullable() /* the first lines, some as HTML */,
  events: z.number() /* the times it meets */,
  startDate: z.string().nullable() /* 2027-01-18T17:30:00, Copenhagen's time */,
  endDate: z.string().nullable(),
  locationSummary: z.string().nullable() /* Aarhus C; "Streames live på Teams. …" */,
  cancelled: z.boolean(),
  admissionClosed: z.boolean(),
  buttonLink: z.string().nullable() /* the ticket seller, when it is not the site */,
});

export default defineOperation({
  name: "POST /api/shop/products",
  effect: "read",
  rest: {
    method: "POST",
    path: "/api/shop/products",
    query: (v) => ({ page: String(v.page), pageSize: String(PAGE_SIZE) }),
    body: (v) => ({ siteId: 1, areaId: v.areaId, query: "", events: null, weekdays: [], orderBy: 0, keyAccountOnly: false, fewAvailable: 0, oneTimeEvent: 1 }),
  },
  variables: z.object({ areaId: z.number().int(), page: z.number().int().min(1) }),
  response: z.object({ totalItems: z.number(), totalPages: z.number(), items: z.array(product) }),
  needs: { areaId: { value: 1 }, page: { value: 1 } },
});

/** The product `check` reads: one held at a place. */
export const sample = (r: { items: { id: number; locationSummary: string | null }[] }) => r.items.find((p) => !isStream(p))?.id;
