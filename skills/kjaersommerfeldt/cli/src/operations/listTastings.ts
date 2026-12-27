// From captures/event-list/GET-smagninger-id-id.shape.json: the shop's list of tastings in one city, server-rendered, with
// one card per tasting, months ahead and soonest first. It has no paging: the page shows all the shop's search gives.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { LISTS, isReadable } from "../lib/events";

const card = z.object({
  href: z.string().nullable() /* /smagninger/aarhus/<slug>/p-85251/ */,
  title: z.string().nullable(),
  kind: z.string().nullable() /* Smagning Aarhus, Kursus København */,
  text: z.string().nullable(),
  place: z.string().nullable() /* Turbinehallen, Kalkværksvej 12, 8000 Aarhus */,
  date: z.string().nullable() /* Friday, 08 January 2027, or lørdag, 1. maj 2027 */,
  hours: z.string().nullable() /* Kl. 17:00 - 19:00 */,
  price: z.string().nullable() /* 2.499 */,
  button: z.string().nullable() /* Læg i kurv, Udsolgt */,
});

export default defineOperation({
  name: "GET /smagninger/:town/:id/",
  effect: "read",
  rest: { method: "GET", path: "/smagninger/:town/:id/" },
  html: {
    fields: {
      cards: {
        each: ".product-card--event",
        in: ".grouped-category-page",
        fields: {
          href: { css: "a.product-link", attr: "href" },
          title: ".product-link__name",
          kind: ".product-description__product-brand",
          text: ".product-description__description",
          place: ".d-flex:has(.icon--map-marker-small) > .product-event-meta__text",
          date: ".product-event-meta__text--date",
          hours: ".d-flex:has(.icon--watch) > .product-event-meta__text",
          price: ".product-price__price",
          button: ".product-basket-button__wrapper button",
        },
      },
    },
  },
  variables: z.object({ town: z.string().regex(/^[a-z]+$/), id: z.string().regex(/^c-\d+$/) }),
  response: z.object({ cards: z.array(card) }).superRefine(({ cards }, ctx) => {
    // Cards none of which can be read are a changed layout.
    if (cards.length > 0 && !cards.some(isReadable)) {
      ctx.addIssue({ code: "custom", path: ["cards"], message: "no card on the page has a link, a title and a date" });
    }
  }),
  needs: { town: { value: LISTS.kbh!.town }, id: { value: LISTS.kbh!.id } },
});
