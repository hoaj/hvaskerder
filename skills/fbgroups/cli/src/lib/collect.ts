// Every group's posts and the events read out of them, kept in one file: a group is read at most every READ_EVERY, a post
// is asked of the model once, and a group that cannot be read keeps its events for KEEP_FOR.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Failure, type Kind } from "../runtime/envelope";
import { ensureStateDir, stateDir, writePrivateJson } from "../runtime/session";
import site from "../site";
import type { Group } from "./groups";
import { readPosts, SINCE_DAYS } from "./posts";
import { copenhagen, PROMPT_VERSION, readEvents, type Llm, type PostEvent } from "./read";

const HOUR = 3600_000;
/** Facebook shows its sign-in page to a group read more often than about once an hour; a weekly announcement needs no more than this. */
const READ_EVERY = 6 * HOUR;
const KEEP_FOR = 72 * HOUR;
/** After its sign-in page Facebook is not asked from this address for so long, nor for a group that failed. */
const REST = 2 * HOUR;

/** A post whose events have been read. */
interface Read {
  time: string;
  url: string;
  text: string | null;
  /** Of the text: an edited one is read again. "" while the model has not answered for it: asked again at every run. */
  hash: string;
  events: PostEvent[];
}
interface State {
  prompt: number;
  walledUntil: number;
  /** `at`: the last good reading, 0 before the first. `failed`: the last try, when it failed. */
  groups: Record<string, { at: number; posts: Record<string, Read>; failed?: { at: number; kind: Kind; message: string; blocked?: string } }>;
}

type Env = Record<string, string | undefined>;
/** On the website's server its data folder, which outlives a release; else the skill's own state folder. */
const homeOf = (env: Env): string => (env.DATA_DIR ? join(env.DATA_DIR, "state", "fbgroups") : stateDir(site, env));
const hashOf = (text: string | null): string => createHash("sha256").update(text ?? "").digest("hex").slice(0, 16);

function load(file: string): State {
  try {
    const s = JSON.parse(readFileSync(file, "utf8")) as State;
    // a new prompt: every post is read again at the group's next reading, which is due now
    if (s.prompt !== PROMPT_VERSION) for (const g of Object.values(s.groups)) {
      g.at = 0;
      for (const p of Object.values(g.posts)) p.hash = "";
    }
    return { ...s, prompt: PROMPT_VERSION };
  } catch {
    // none yet, or unreadable: every group is read once
  }
  return { prompt: PROMPT_VERSION, walledUntil: 0, groups: {} };
}

export interface Found {
  group: Group;
  /** `<post>-<number>`, the same as long as the post is not edited. */
  id: string;
  post: Read;
  event: PostEvent;
  /** The post announces this event alone, so its whole text is about it. */
  alone: boolean;
}

export async function collect(groups: readonly Group[], llm: Llm, env: Env, note: (s: string) => void, now = Date.now()): Promise<{ found: Found[]; whole: boolean; unread: number }> {
  const home = ensureStateDir(homeOf(env));
  const file = join(home, "events.json");
  const state = load(file);
  let whole = true, unread = 0, answered = 0;
  let gone: Failure | undefined;

  /** From this address, and through the server's proxy while Facebook shows this address its sign-in page. */
  const read = async (group: string) => {
    const proxy = env.FACEBOOK_PROXY;
    if (now >= state.walledUntil) {
      try {
        return await readPosts(group, home, env, now);
      } catch (e) {
        if (!(e instanceof Failure) || !e.details.blocked) throw e;
        state.walledUntil = now + REST;
        if (!proxy) throw e;
      }
    }
    if (!proxy) throw new Failure("network", "Facebook showed its sign-in page lately and is not asked now", { blocked: "sign-in-wall" });
    return readPosts(group, home, env, now, proxy);
  };

  /** The model's answer for a post's text; a post it does not answer for is kept as asked for again, with what it said before. */
  const ask = async (name: string, p: { time: string; url: string; text: string | null }, before?: Read): Promise<Read> => {
    try {
      const events = await readEvents(llm, name, p);
      answered++;
      return { time: p.time, url: p.url, text: p.text, hash: hashOf(p.text), events };
    } catch (e) {
      unread++;
      note(`${name}: a post could not be read: ${(e as Error).name}`);
      return { time: p.time, url: p.url, text: p.text, hash: "", events: before?.events ?? [] };
    }
  };

  for (const { group, name } of groups) {
    const kept = (state.groups[group] ??= { at: 0, posts: {} });
    if (now - kept.at < READ_EVERY) {
      // between readings only the posts the model has not answered for are asked again, from their kept text
      const pending = Object.entries(kept.posts).filter(([, p]) => !p.hash);
      if (!pending.length) continue;
      await Promise.all(pending.map(async ([id, p]) => void (kept.posts[id] = await ask(name, p, p))));
    } else try {
      const { failed } = kept;
      if (failed && now - failed.at < REST) throw new Failure(failed.kind, failed.message, failed.blocked ? { blocked: failed.blocked } : {});
      const { posts, reachedSince } = await read(group);
      const before = kept.posts;
      // a post older than the reading is kept while an event of it is to come; a newer one that is gone was deleted. A
      // reading that stopped short of its ten days (the limit, or Facebook's paging stopped) reaches only its oldest post.
      const since = new Date(now - SINCE_DAYS * 24 * HOUR).toISOString();
      const oldest = posts.map((p) => p.time).sort()[0];
      const reached = reachedSince || !oldest ? since : oldest;
      const next = Object.fromEntries(Object.entries(before).filter(([id, p]) => !posts.some((q) => q.legacyId === id) && p.time < reached && p.events.some((e) => e.dates.some((d) => d >= copenhagen(now)))));
      await Promise.all(
        posts.map(async (p) => {
          const old = before[p.legacyId];
          next[p.legacyId] = old?.hash && old.hash === hashOf(p.text) ? old : await ask(name, p, old);
        }),
      );
      state.groups[group] = { at: now, posts: next };
    } catch (e) {
      const f = e instanceof Failure ? e : new Failure("bug", `${name}: ${(e as Error).name}`);
      if (!kept.failed || now - kept.failed.at >= REST) kept.failed = { at: now, kind: f.kind, message: f.message, ...(f.details.blocked && { blocked: f.details.blocked }) };
      whole = false;
      // the other groups are read all the same, and kept for when this one works again or is taken off the list
      if (now - kept.at > KEEP_FOR) gone ??= f;
      note(`${name}: not read now, its events are from the last reading`);
    }
    // another city's groups, in the same file, may have been read meanwhile
    const latest = load(file);
    state.walledUntil = Math.max(state.walledUntil, latest.walledUntil);
    writePrivateJson(file, { ...latest, walledUntil: state.walledUntil, groups: { ...latest.groups, [group]: state.groups[group] } });
  }
  if (gone) throw gone;
  // several posts and not one answer: the model or its key is gone, which an incomplete answer would never tell
  if (unread > 1 && !answered) throw new Failure("network", `The model answered for none of ${unread} posts`);

  const found = groups.flatMap((group) =>
    Object.entries(state.groups[group.group]?.posts ?? {}).flatMap(([id, post]) => post.events.map((event, i) => ({ group, id: `${id}-${i}`, post, event, alone: post.events.length === 1 }))),
  );
  return { found, whole: whole && unread === 0, unread };
}
