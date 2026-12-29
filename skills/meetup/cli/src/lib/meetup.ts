// A page of Meetup's event search, from the meetup binary of https://github.com/hoaj/meetup-plugin.
import { join } from "node:path";
import { z } from "zod";
import { Failure } from "../runtime/envelope";

const TIMEOUT_MS = 60_000;

const event = z.object({
  id: z.string(), url: z.string(), name: z.string(), description: z.string().nullable(), startUtc: z.string(), endUtc: z.string().nullable(),
  locationType: z.string(), status: z.string().nullable(),
  venue: z.object({ name: z.string().nullable(), fullAddress: z.string().nullable(), city: z.string().nullable(), postalCode: z.string().nullable(), latitude: z.number().nullable(), longitude: z.number().nullable() }).nullable(),
  group: z.object({ name: z.string(), isPrivate: z.boolean().nullable(), category: z.string().nullable() }).nullable(),
  topics: z.array(z.string()), isFree: z.boolean().nullable(), priceMin: z.number().nullable(), currency: z.string().nullable(),
  guestCount: z.number().nullable(), capacity: z.number().nullable(), rsvpsClosed: z.boolean().nullable(),
});
export type Event = z.infer<typeof event>;
const answer = z.object({ events: z.array(event), nextCursor: z.string().nullable() });

type Env = Record<string, string | undefined>;

/** Runs `meetup event search <args>`. Throws a Failure: `blocked` in its details when Meetup refused it as automated. */
export async function search(args: string[], home: string, env: Env): Promise<z.infer<typeof answer>> {
  let child;
  try {
    child = Bun.spawn([env.MEETUP_BIN ?? "meetup", "event", "search", ...args], {
      env: { PATH: env.PATH, HOME: env.HOME, SITE_CLI_HOME: join(home, "meetup"), SITE_CLI_NONINTERACTIVE: "1" },
      stdout: "pipe", stderr: "ignore", timeout: TIMEOUT_MS,
    });
  } catch {
    throw new Failure("input", "The meetup program is missing: install https://github.com/hoaj/meetup-plugin and set MEETUP_BIN to its binary.");
  }
  const [out, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  let json: any;
  try {
    json = JSON.parse(out);
  } catch {
    throw new Failure(child.signalCode ? "network" : "bug", `meetup gave no JSON (exit ${code})`);
  }
  // the program's own message holds no site data
  if (code === 5) throw new Failure("network", `Meetup did not answer: ${json.error?.message ?? "no message"}`, json.error?.blocked ? { blocked: json.error.blocked } : {});
  if (code !== 0) throw new Failure("bug", `meetup failed (exit ${code}, ${json.error?.kind ?? "no kind"}): ${json.error?.message ?? "no message"}`);
  const parsed = answer.safeParse(json);
  if (!parsed.success) throw new Failure("bug", "meetup answered in another shape: its pinned version and this skill disagree");
  return parsed.data;
}
