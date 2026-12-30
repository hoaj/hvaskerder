// A group's newest posts, from the facebook-groups binary, which reads them signed out.
import { join } from "node:path";
import { z } from "zod";
import { Failure } from "../runtime/envelope";

/** Days back a reading goes: a weekly announcement is in it, and what is older has been. */
export const SINCE_DAYS = 10;
/** A busy group writes a dozen reports after each run; more than this in SINCE_DAYS and the oldest are not read. */
const LIMIT = 60;
const TIMEOUT_MS = 120_000;

// a post shared into the group has its words in the shared post
const post = z
  .object({ legacyId: z.string(), url: z.string(), time: z.string(), text: z.string().nullish(), sharedPost: z.object({ text: z.string().nullish() }).nullish() })
  .transform(({ sharedPost, ...p }) => ({ ...p, text: p.text || sharedPost?.text || null }));
export type Post = z.output<typeof post>;
const answer = z.object({ posts: z.array(post), reachedSince: z.boolean().nullish().transform((b) => b === true) });
export type Reading = z.output<typeof answer>;

type Env = Record<string, string | undefined>;

/** Runs `facebook-groups post list`. `reachedSince`: the reading went back the whole SINCE_DAYS. Throws a Failure: `blocked` in its details when Facebook showed its sign-in page. */
export async function readPosts(group: string, home: string, env: Env, now: number, proxy?: string): Promise<Reading> {
  const bin = env.FACEBOOK_GROUPS_BIN ?? "facebook-groups";
  const since = new Date(now - SINCE_DAYS * 86_400_000).toISOString();
  let child;
  try {
    child = Bun.spawn([bin, "post", "list", "--group", group, "--since", since, "--limit", String(LIMIT)], {
      // only what it needs: it never sees the model's key
      env: { PATH: env.PATH, HOME: env.HOME, SITE_CLI_HOME: join(home, "posts"), SITE_CLI_NONINTERACTIVE: "1", ...(proxy && { SITE_CLI_PROXY: proxy }) },
      stdout: "pipe", stderr: "ignore", timeout: TIMEOUT_MS,
    });
  } catch {
    throw new Failure("input", "The facebook-groups program is missing: install https://github.com/hoaj/facebook-groups-plugin and set FACEBOOK_GROUPS_BIN to its binary.");
  }
  const [out, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  let json: any;
  try {
    json = JSON.parse(out);
  } catch {
    throw new Failure(child.signalCode ? "network" : "bug", `facebook-groups gave no JSON for ${group} (exit ${code})`);
  }
  if (code === 5) throw new Failure("network", `Facebook did not answer for ${group}`, json.error?.blocked ? { blocked: json.error.blocked } : {});
  // the program's own message holds no site data
  if (code !== 0) throw new Failure("bug", `facebook-groups failed for ${group} (exit ${code}): ${json.error?.fingerprint ?? json.error?.message ?? "no message"}`);
  return answer.parse(json);
}
