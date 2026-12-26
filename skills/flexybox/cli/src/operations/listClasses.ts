// From captures/event-list/GET-api-Local-id-v1-classes.shape.json: a studio's public schedule at Flexybox, every class
// that starts from StartTime to EndTime (the studio's local time, Europe/Copenhagen, no offset), with its type, place,
// how many have booked and the single ticket's price. `tenant` names the studio, as in its booking page
// (https://profile.flexybox.com/<tenant>/classes-new), which sends the same with more filters, all empty.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const cls = z.object({
  Id: z.string(),
  ClassTypeName: z.string(),
  ClassTypeDescription: z.string().nullish(),
  StartTime: z.string() /* 2026-12-28T09:00:00, the studio's time */,
  EndTime: z.string().nullish(),
  MemberCount: z.number(),
  MemberMax: z.number(),
  LocationName: z.string().nullish(),
  IsCanceled: z.boolean(),
  // A room hired for a group ("Privat event").
  IsBlocked: z.boolean().nullish(),
  DepartmentId: z.string(),
  // The single ticket's price; null for a class only members can book.
  ProductPrice: z.number().nullish(),
  StoreUrl: z.string().nullish(),
});

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

export default defineOperation({
  name: "GET /api/Local/:id/v1/classes",
  effect: "read",
  rest: { method: "GET", path: "/api/Local/:tenant/v1/classes", query: (v) => ({ StartTime: v.StartTime, EndTime: v.EndTime }) },
  variables: z.object({
    tenant: z.string().regex(/^[a-z0-9-]+$/),
    StartTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/),
    EndTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/),
  }),
  response: z.object({ Classes: z.array(cls) }).superRefine(({ Classes }, ctx) => {
    // An empty week is an empty list; classes none of which has a name and a start are a changed answer.
    if (Classes.length > 0 && !Classes.some((c) => c.ClassTypeName.trim() && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(c.StartTime))) {
      ctx.addIssue({ code: "custom", path: ["Classes"], message: "no class has a class type's name and a start time" });
    }
  }),
  needs: { tenant: { value: "saunahouse" }, StartTime: { value: `${day(0)}T00:00:00` }, EndTime: { value: `${day(7)}T23:59:59` } },
});
