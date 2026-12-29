// The museum's times in Understory, the booking system behind the calendar's «Book»: another host than the museum's
// (`host`), read as skills/understory reads it, no Capture. The calendar says neither when a tour ends, nor whether it is
// full, nor what a talk costs; this does. It answers the times from `from` to `to`, by date, the full ones too.
import { z } from "zod";
import { COMPANY } from "../lib/events";
import { defineOperation } from "../runtime/operation";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Understory answers nothing when `from` and `to` are both today: ask to the day after, the command keeps only its own dates (#591)
const dayAfter = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10);

export default defineOperation({
  name: "GET /companies/:id/upcoming",
  effect: "read",
  host: { origin: "https://bfui7akuui.execute-api.eu-west-1.amazonaws.com", headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" } },
  rest: { method: "GET", path: "/companies/:id/upcoming", query: (v) => ({ language: "da", filterLanguages: "", from: v.from, to: v.to && dayAfter(v.to) }) },
  variables: z.object({ id: z.string().min(1), from: isoDate, to: isoDate.optional() }),
  response: z
    .object({
      items: z.array(
        z.object({
          date: isoDate,
          times: z.array(
            z.object({
              id: z.string().min(1) /* the tour's, as in the calendar's link to it */,
              time: z.string().regex(/^\d{2}:\d{2}/),
              endTime: z.string().regex(/^\d{2}:\d{2}/).nullish(),
              availableSeats: z.object({ total: z.number() }),
              displayPrice: z.number().nullish() /* the lowest: the booking page says "Fra 50 kr." */,
            }),
          ),
        }),
      ),
    })
    .transform(({ items }) =>
      items.flatMap(({ date, times }) => times.map((t) => ({ id: t.id, date, time: t.time.slice(0, 5), endTime: t.endTime?.slice(0, 5) ?? null, seatsLeft: t.availableSeats.total, price: t.displayPrice ?? null }))),
    ),
  needs: { id: { value: COMPANY }, from: { value: new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" }) } },
});
