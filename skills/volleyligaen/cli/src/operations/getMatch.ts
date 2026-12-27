// A match's own page, server-rendered and read with a plain GET, no Capture: the day with its year, and the hall with its
// address. Its referees are named there too, and are left where they are.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { CLUBS, mended, pageOf, type Match } from "../lib/events";
import listMatches from "./listMatches";

const HOME: string[] = Object.values(CLUBS).flatMap((c) => [...c.herrer]);

export default defineOperation({
  name: "GET /kampe/:match/",
  effect: "read",
  rest: { method: "GET", path: "/kampe/:match/" },
  html: {
    fields: {
      info: { each: "div:has(> p.p1)", in: ".info-box", fields: { label: "p.p1", lines: { css: "p.p2", lines: true } } },
    },
  },
  variables: z.object({ match: z.string().regex(/^[a-z0-9-]+$/) }),
  response: z
    .object({ info: z.array(z.object({ label: z.string().min(1), lines: z.array(z.string()) })) })
    .superRefine(({ info }, ctx) => {
      for (const label of ["Tidspunkt:", "Spillested:"]) if (!info.some((i) => i.label === label)) ctx.addIssue({ code: "custom", path: ["info"], message: `the match's page has no ${label}` });
    })
    // the referees' names never leave the page
    .transform(({ info }) => ({ info: info.filter((i) => i.label !== "Dommere:") })),
  needs: { match: { from: listMatches.name, pick: (r: { matches: Match[] }) => r.matches.filter((m) => HOME.includes(mended(m.teams[0]!))).map(pageOf).find(Boolean) } },
});
