// A page of Eventbrite's search, from the eventbrite binary of https://github.com/hoaj/eventbrite-plugin.
import { join } from "node:path";
import { z } from "zod";
import { Failure } from "../runtime/envelope";

const TIMEOUT_MS = 60_000;

const event = z.object({
  id: z.string(), name: z.string(), summary: z.string().nullable(), start: z.string(), end: z.string().nullable(), timezone: z.string().nullable(), online: z.boolean(), cancelled: z.boolean().nullable(), url: z.string(),
  venue: z.object({ name: z.string().nullable(), address: z.string().nullable(), city: z.string().nullable(), lat: z.number().nullable(), lng: z.number().nullable() }).nullable(),
  organizerId: z.string().nullable(), tags: z.array(z.string()),
});
export type Event = z.infer<typeof event>;
const answer = z.object({ pageCount: z.number(), events: z.array(event) });

type Env = Record<string, string | undefined>;

/** Runs `eventbrite event search <args>`. Throws a Failure: `blocked` in its details when Eventbrite refused it as automated. */
export async function search(args: string[], home: string, env: Env): Promise<z.infer<typeof answer>> {
  let child;
  try {
    child = Bun.spawn([env.EVENTBRITE_BIN ?? "eventbrite", "event", "search", ...args], {
      env: { PATH: env.PATH, HOME: env.HOME, SITE_CLI_HOME: join(home, "eventbrite"), SITE_CLI_NONINTERACTIVE: "1" },
      stdout: "pipe", stderr: "ignore", timeout: TIMEOUT_MS,
    });
  } catch {
    throw new Failure("input", "The eventbrite program is missing: install https://github.com/hoaj/eventbrite-plugin and set EVENTBRITE_BIN to its binary.");
  }
  const [out, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  let json: any;
  try {
    json = JSON.parse(out);
  } catch {
    throw new Failure(child.signalCode ? "network" : "bug", `eventbrite gave no JSON (exit ${code})`);
  }
  // the program's own message holds no site data, and says "(HTTP 429)" when Eventbrite was asked too much
  if (code === 5) throw new Failure("network", `Eventbrite did not answer: ${json.error?.message ?? "no message"}`, json.error?.blocked ? { blocked: json.error.blocked } : {});
  if (code !== 0) throw new Failure("bug", `eventbrite failed (exit ${code}, ${json.error?.kind ?? "no kind"}): ${json.error?.message ?? "no message"}`);
  return answer.parse(json);
}
