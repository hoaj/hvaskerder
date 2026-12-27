// The call the club's calendar page (/cms/Activity.aspx) makes for the days it shows, read with a plain GET, no Capture.
// Both days are included, and so is what is over.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

export default defineOperation({
  name: "GET /cms/include/api/calendarj.aspx",
  effect: "read",
  rest: { method: "GET", path: "/cms/include/api/calendarj.aspx", query: (v) => ({ start: v.from, end: v.to, tag: "" }) },
  variables: z.object({ from: isoDate, to: isoDate }),
  response: z.array(
    z.object({
      title: z.string() /* ÅBEN FREDAG */,
      start: z.string() /* 2027-01-08T16:00 */,
      end: z.string(),
      calendarEventTimeID: z.number().int(),
      allDay: z.boolean(),
      isClosingDay: z.boolean(),
    }),
  ),
  needs: { from: { value: day(0) }, to: { value: day(13) } },
});
