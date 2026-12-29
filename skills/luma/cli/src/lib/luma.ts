// Luma's events and event pages, from the luma binary of https://github.com/hoaj/luma-plugin.
import { join } from "node:path";
import { z } from "zod";
import { Failure } from "../runtime/envelope";

const TIMEOUT_MS = 60_000;

const event = z.object({
  id: z.string().min(1),
  // a link a host calendar has to an event on another site: no Luma page, price or end
  external: z.boolean(),
  url: z.string().min(1),
  name: z.string(),
  startUtc: z.string(),
  endUtc: z.string().nullable(),
  locationType: z.string().nullable() /* offline, online, … */,
  visibility: z.string().nullable() /* public, members-only, … */,
  venue: z
    .object({ name: z.string().nullable(), fullAddress: z.string().nullable(), countryCode: z.string().nullable(), latitude: z.number().nullable(), longitude: z.number().nullable() })
    .nullable(),
  isFree: z.boolean().nullable(),
  // in whole units of `currency`
  priceMin: z.number().nullable(),
  priceMax: z.number().nullable(),
  currency: z.string().nullable(),
  registration: z.string().nullable() /* open, waitlist, sold-out, … */,
});
export type Event = z.infer<typeof event>;
const list = z.object({ events: z.array(event), nextCursor: z.string().nullable() });
export type Page = z.infer<typeof list>;
const detail = event.extend({
  description: z.string().nullable(),
  categories: z.array(z.string()),
  soldOut: z.boolean().nullable(),
  // without the hidden ones
  ticketTypes: z.array(z.object({ flexible: z.boolean().nullable(), available: z.boolean(), membersOnly: z.boolean() })),
});
export type Detail = z.infer<typeof detail>;

type Env = Record<string, string | undefined>;

/** Runs `luma <args>` and returns its answer. Throws a Failure: `blocked` in its details when Luma refused it as automated. */
async function luma(args: string[], home: string, env: Env): Promise<unknown> {
  let child;
  try {
    child = Bun.spawn([env.LUMA_BIN ?? "luma", ...args], {
      env: { PATH: env.PATH, HOME: env.HOME, SITE_CLI_HOME: join(home, "luma"), SITE_CLI_NONINTERACTIVE: "1" },
      stdout: "pipe", stderr: "ignore", timeout: TIMEOUT_MS,
    });
  } catch {
    throw new Failure("input", "The luma program is missing: install https://github.com/hoaj/luma-plugin and set LUMA_BIN to its binary.");
  }
  const [out, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  let json: any;
  try {
    json = JSON.parse(out);
  } catch {
    throw new Failure(child.signalCode ? "network" : "bug", `luma gave no JSON (exit ${code})`);
  }
  // the program's own message holds no site data
  if (code === 5) throw new Failure("network", `Luma did not answer: ${json.error?.message ?? "no message"}`, json.error?.blocked ? { blocked: json.error.blocked } : {});
  if (code !== 0) throw new Failure("bug", `luma failed (exit ${code}, ${json.error?.kind ?? "no kind"}): ${json.error?.message ?? "no message"}`);
  return json;
}

/** The program's answer as this skill reads it: another shape means its pinned version and this skill disagree. */
function read<T>(schema: z.ZodType<T>, answer: unknown, what: string): T {
  const r = schema.safeParse(answer);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  throw new Failure("bug", `luma ${what} gave another shape than this skill reads (${issue?.path.join(".") || "the answer"}: ${issue?.message ?? "?"})`);
}

/** A page of Luma's search near a city: `event search <args>`. */
export const search = async (args: string[], home: string, env: Env) => read(list, await luma(["event", "search", ...args], home, env), "event search");
/** A page of a host calendar's coming events: `calendar events <args>`. */
export const calendarEvents = async (args: string[], home: string, env: Env) => read(list, await luma(["calendar", "events", ...args], home, env), "calendar events");
/** One event's page: `event show --id <id>`. */
export const show = async (id: string, home: string, env: Env) => read(detail, await luma(["event", "show", "--id", id], home, env), "event show");
