// From captures/event-list/POST-root.shape.json: the calendar's events in a period, all in one answer:
// { cals: { <calendar>: { json: [<an event's data>], html: <the events as cards, with their text> } } }.
// A read, sent as POST. The period is in seconds, and what is on in any part of it is in the answer.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { isReadable } from "../lib/events";

const answer = z.object({ cals: z.object({ calendar: z.object({ json: z.array(z.unknown()), html: z.string() }) }) });

/** A WordPress field: a list of one value, or "" when the event has none. */
const field = z.union([z.array(z.string().nullable()), z.string()]).optional();
const event = z.object({
  _ID: z.string() /* 37014_0: the event and which of its repeats */,
  unix_start: z.number(),
  unix_end: z.number(),
  event_pmv: z.object({
    _status: field /* scheduled, cancelled, postponed */,
    evcal_location_name: field /* Folkestedet; an address when Facebook has no name */,
    evcal_location: field,
    evcal_organizer: field,
    ife_facebook_event_id: field,
    ife_event_link: field /* the event on Facebook, or its ticket shop */,
  }),
});
const card = z.object({ id: z.string().nullable(), title: z.string().nullable(), url: z.string().nullable(), text: z.array(z.string()).nullable() });

export default defineOperation({
  name: "POST /",
  effect: "read",
  rest: {
    method: "POST",
    path: "/",
    query: () => ({ "evo-ajax": "eventon_init_load" }),
    body: (v) => ({ nonce: v.nonce, "cals[calendar][sc][focus_start_date_range]": v.start, "cals[calendar][sc][focus_end_date_range]": v.end }),
    bodyType: "form",
  },
  html: {
    // The data and the cards in one piece of HTML.
    from: (body) => {
      const { json, html } = answer.parse(body).cals.calendar;
      return `<script id="data" type="application/json">${JSON.stringify(json).replaceAll("<", "\\u003c")}</script><div id="cards">${html}</div>`;
    },
    fields: {
      events: { css: "#data", json: true },
      cards: {
        each: ".eventon_list_event[data-event_id]",
        in: "#cards",
        fields: {
          id: { css: ":scope", attr: "id" } /* event_37014_0 */,
          title: ".evcal_event_title",
          url: { css: "a[itemprop=url]", attr: "href" },
          text: { css: ".eventon_desc_in", lines: true },
        },
      },
    },
  },
  variables: z.object({ nonce: z.string().min(1), start: z.string().regex(/^\d+$/), end: z.string().regex(/^\d+$/) }),
  response: z.object({ events: z.array(event), cards: z.array(card) }).superRefine((page, ctx) => {
    // Events none of which can be read are a changed layout.
    if (page.events.length > 0 && !page.events.some((e) => isReadable(e, page.cards))) {
      ctx.addIssue({ code: "custom", path: ["cards"], message: "no event has a card with a title and a link" });
    }
  }),
  needs: {
    nonce: { from: "GET /kalender/", pick: (r) => r.params.n },
    start: { value: String(Math.floor(Date.now() / 1000)) },
    end: { value: String(Math.floor(Date.now() / 1000) + 14 * 86_400) },
  },
});
