import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import eventList from "../src/commands/event-list";
import { GROUPS, type Group } from "../src/lib/groups";
import { collect } from "../src/lib/collect";
import { dated, type PostEvent } from "../src/lib/read";
import { failure, tempHome } from "./helpers";

// The program and the model are fakes: a script that prints what the test wrote, and a server that answers from the post's text.
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const day = (n: number) => new Date(Date.now() + n * DAY).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const event = (o: object = {}) => ({ title: "Planted Run", dates: [day(3)], dateWords: "in three days", time: "09:00", endTime: null, venue: null, price: null, free: null, words: null, ...o });
const post = (id: string, o: object = {}) => ({ legacyId: id, url: `https://www.facebook.com/groups/planted/posts/${id}/`, time: new Date(Date.now() - DAY).toISOString(), text: `text of ${id}`, ...o });
const SPARTA = GROUPS.kbh![0]!.group;

let home: ReturnType<typeof tempHome>;
let model: ReturnType<typeof Bun.serve>;
let answers: Record<string, unknown[] | number>;
let asked: { text: string; group: string }[];
let env: Record<string, string>;
const saved = { ...process.env };

beforeAll(() => {
  model = Bun.serve({
    port: 0,
    async fetch(req) {
      const { messages } = (await req.json()) as any;
      const [head, text] = messages[1].content.split("Text:\n");
      asked.push({ text, group: head.match(/^Group: (.*)$/m)[1] });
      const a = answers[text] ?? [];
      return typeof a === "number" ? new Response("", { status: a }) : Response.json({ choices: [{ message: { content: JSON.stringify({ events: a }) } }] });
    },
  });
});
afterAll(() => void model.stop(true));
beforeEach(() => {
  home = tempHome();
  [answers, asked] = [{}, []];
  const bin = join(home.dir, "bin");
  // post list --group <group> --since <time> --limit <n>
  writeFileSync(bin, `#!/bin/sh\necho "$4 $6 \${SITE_CLI_PROXY:-own} \${LLM_API_KEY:-nokey}" >> ${home.dir}/calls\nf=${home.dir}/$4\nif [ -z "$SITE_CLI_PROXY" ] && [ -f "$f.wall" ]; then echo '{"error":{"blocked":"sign-in-wall"}}'; exit 5; fi\ncat "$f"; exit $(cat "$f.exit" 2>/dev/null || echo 0)\n`);
  chmodSync(bin, 0o755);
  for (const g of GROUPS.kbh!) posts(g.group);
  env = { PATH: process.env.PATH!, HOME: home.dir, SITE_CLI_HOME: join(home.dir, "state"), FACEBOOK_GROUPS_BIN: bin, LLM_API_KEY: "planted", LLM_BASE_URL: String(model.url).replace(/\/$/, "") };
});
afterEach(() => {
  process.env = { ...saved };
  home.cleanup();
});
const reading = (group: string, reachedSince: boolean, ps: object[]) => writeFileSync(join(home.dir, group), JSON.stringify({ group: { id: group }, posts: ps, reachedSince }));
const posts = (group: string, ...ps: object[]) => reading(group, true, ps);
const calls = () => (existsSync(join(home.dir, "calls")) ? readFileSync(join(home.dir, "calls"), "utf8").trim().split("\n") : []);
const run = async (args: object = {}) => {
  process.env = { ...env };
  return (await eventList.run((eventList.args as any).parse({ from: day(1), to: day(14), ...args }), { note: () => {} } as never)) as any;
};
const llm = () => ({ baseUrl: env.LLM_BASE_URL!, apiKey: "planted", model: "planted" });
const PLANTED: Group = { group: "planted", name: "Planted Club" };
/** A reading at `hours` from now: past READ_EVERY each is a new one. */
const later = (hours: number, groups: readonly Group[] = GROUPS.kbh!) => collect(groups, llm(), env, () => {}, Date.now() + hours * HOUR);

describe("event list", () => {
  test("Sparta's Sunday run at Østerbro Stadion, a run outdoors, linking to the post", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event({ title: "Fællestræning: 16 km til Charlottenlund", venue: "Østerbro Stadion" })];
    const r = await run();
    expect(r).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(r.events).toEqual([
      {
        id: `P1-0-${day(3)}`, title: "Fællestræning: 16 km til Charlottenlund", date: day(3), time: "09:00", endTime: null, venue: "Østerbro Stadion", address: "Gunnar Nu Hansens Plads 7, 2100 København Ø", area: "kbh",
        priceDKK: null, priceText: null, free: null, soldOut: null, cancelled: false, url: "https://www.facebook.com/groups/planted/posts/P1/", group: "Spartas Søndagsfællestræning", categories: ["Løb"], outdoors: true,
        ticketUrl: null, description: "text of P1",
      },
    ]);
    expect(asked).toEqual([{ text: "text of P1", group: "Spartas Søndagsfællestræning" }]);
    expect((eventList.output as any).safeParse(r).success).toBe(true);
  });

  test("the program is asked for the last ten days of posts, and never sees the model's key", async () => {
    await run();
    const [group, since, proxy, key] = calls()[0]!.split(" ");
    expect([group, proxy, key]).toEqual([SPARTA, "own", "nokey"]);
    expect(Math.abs(Date.parse(since!) - (Date.now() - 10 * DAY))).toBeLessThan(60_000);
  });

  test("a group is read at most every six hours; a post is asked once, and again when it is edited", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event()];
    await run();
    expect((await run()).total).toBe(1);
    expect([calls().length, asked.length]).toEqual([1, 1]);
    await later(7);
    expect([calls().length, asked.length]).toEqual([2, 1]);
    posts(SPARTA, post("P1", { text: "AFLYST" }));
    expect((await later(14)).found).toEqual([]);
  });

  test("a post that a group's reports pushed out of the reading stays while its run is to come; a newer one gone was deleted", async () => {
    const at = (d: number) => ({ time: new Date(Date.now() - d * DAY).toISOString() });
    posts(SPARTA, post("NEW", at(1)), post("OLD", at(9.9)));
    answers["text of NEW"] = [event({ title: "New" })];
    answers["text of OLD"] = [event({ title: "Old", dates: [day(3)] })];
    await run();
    posts(SPARTA, post("NEWEST", at(0)));
    // a day later OLD is older than the reading's ten days, NEW is not
    expect((await later(24)).found.map((f) => f.event.title)).toEqual(["Old"]);
  });

  test("a reading that stopped short of its ten days drops no post older than its oldest", async () => {
    const at = (d: number) => ({ time: new Date(Date.now() - d * DAY).toISOString() });
    posts(SPARTA, post("NEW", at(1)), post("WEEK", at(5)));
    answers["text of NEW"] = [event({ title: "New", dates: [day(2)] })];
    answers["text of WEEK"] = [event({ title: "Week" })];
    await run();
    reading(SPARTA, false, [post("NEWEST", at(0)), post("NEW", at(1))]);
    expect((await later(7)).found.map((f) => f.event.title).sort()).toEqual(["New", "Week"]);
    posts(SPARTA, post("NEWEST", at(0)), post("NEW", at(1)));
    expect((await later(14)).found.map((f) => f.event.title)).toEqual(["New"]);
  });

  test("a post shared into the group is read by its shared text", async () => {
    posts(SPARTA, post("SHARED", { text: null, sharedPost: { text: "shared words" } }));
    answers["shared words"] = [event()];
    expect((await run()).total).toBe(1);
  });

  test("two cities read at once: neither forgets what the other has read", async () => {
    posts(SPARTA, post("P1"));
    posts("planted", post("S1"));
    answers["text of S1"] = answers["text of P1"] = [event()];
    await Promise.all([later(0), later(0, [PLANTED])]);
    expect(asked).toHaveLength(2);
    await Promise.all([later(7), later(7, [PLANTED])]);
    expect(asked).toHaveLength(2);
  });

  test("a post with no text is not asked", async () => {
    posts(SPARTA, post("PHOTO", { text: null }));
    expect(await run()).toMatchObject({ total: 0, complete: true });
    expect(asked).toEqual([]);
  });

  test("a post the model cannot read keeps the answer incomplete, and is asked again at every run, without reading the group", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = 500;
    expect(await run()).toMatchObject({ events: [], complete: false, unreadable: 1 });
    expect(await run()).toMatchObject({ events: [], complete: false, unreadable: 1 });
    answers["text of P1"] = [event()];
    expect(await run()).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect([calls().length, asked.length]).toEqual([1, 3]);
    await run();
    expect(asked).toHaveLength(3);
  });

  test("an edited post the model cannot read keeps what it said before until it answers", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event()];
    await run();
    posts(SPARTA, post("P1", { text: "edited" }));
    answers["edited"] = 500;
    const r = await later(7);
    expect([r.whole, r.found.length]).toEqual([false, 1]);
  });

  test("no answer for several posts fails the run: the model is gone", async () => {
    posts(SPARTA, post("P1"), post("P2"));
    answers["text of P1"] = answers["text of P2"] = 401;
    expect(await failure(run())).toMatchObject({ kind: "network" });
  });

  test("a cancelled run is one, shown when asked for", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event({ cancelled: true })];
    expect((await run()).total).toBe(0);
    expect((await run({ includeCancelled: true })).events[0].cancelled).toBe(true);
  });

  test("the week's announcement and a reminder are one run: the post about it alone, then the newest", async () => {
    const at = (d: number) => ({ time: new Date(Date.now() - d * DAY).toISOString() });
    posts(SPARTA, post("WEEK", at(2)), post("REMINDER", at(1)), post("PLAN", at(3)));
    answers["text of WEEK"] = [event({ title: "Søndagsløb" })];
    answers["text of REMINDER"] = [event({ title: "Husk søndag!" })];
    answers["text of PLAN"] = [event({ title: "Søndagsløb" }), event({ title: "Nytårsløb", dates: [day(5)], words: "nytårsløb" })];
    expect((await run()).events.map((e: any) => [e.date, e.title, e.description])).toEqual([
      [day(3), "Husk søndag!", "text of REMINDER"],
      [day(5), "Nytårsløb", null],
    ]);
  });

  test("an event the model garbled costs itself alone; another place is the post's, without the group's address", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event({ title: null }), event({ venue: "Planted Park", time: "10:00" })];
    expect((await run()).events.map((e: any) => [e.time, e.venue, e.address])).toEqual([["10:00", "Planted Park", null]]);
  });

  test("a group that is gone fails the run after the others are read, and is not asked again for two hours", async () => {
    writeFileSync(join(home.dir, "planted"), '{"error":{"message":"no such group"}}');
    writeFileSync(join(home.dir, "planted.exit"), "2");
    posts(SPARTA, post("P1"));
    const both = [PLANTED, ...GROUPS.kbh!];
    expect(await failure(collect(both, llm(), env, () => {}))).toMatchObject({ kind: "bug" });
    expect(asked.map((a) => a.text)).toEqual(["text of P1"]);
    expect(await failure(collect(both, llm(), env, () => {}, Date.now() + HOUR))).toMatchObject({ kind: "bug" });
    expect(calls().filter((c) => c.startsWith("planted"))).toHaveLength(1);
  });

  test("a wall: the address rests, the group's events stay from its last reading for three days, then the run fails", async () => {
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event()];
    await run();
    writeFileSync(join(home.dir, `${SPARTA}.wall`), "");
    expect((await later(7)).whole).toBe(false);
    expect(calls()).toHaveLength(2);
    expect((await later(8)).found).toHaveLength(1);
    expect(calls()).toHaveLength(2);
    expect(await failure(later(4 * 24))).toMatchObject({ kind: "network", details: { blocked: "sign-in-wall" } });
  });

  test("with the server's proxy a walled group is read through it", async () => {
    env.FACEBOOK_PROXY = "http://planted.example:80";
    writeFileSync(join(home.dir, `${SPARTA}.wall`), "");
    posts(SPARTA, post("P1"));
    answers["text of P1"] = [event()];
    expect(await run()).toMatchObject({ total: 1, complete: true });
    expect(calls().map((c) => c.split(" ").slice(2).join(" "))).toEqual(["own nokey", "http://planted.example:80 nokey"]);
  });

  test("no key, no program: wrong input that says what to do", async () => {
    env.FACEBOOK_GROUPS_BIN = join(home.dir, "nothing");
    expect(await failure(run())).toMatchObject({ kind: "input" });
    delete env.LLM_API_KEY;
    expect(await failure(run())).toMatchObject({ kind: "input" });
  });
});

test("dated: a date must be real, ahead, given by words, and on the weekday they name", () => {
  // 2030-12-22 is a Sunday
  const ok = (dates: string[], dateWords: string | null) => dated({ dates, dateWords } as PostEvent, "2030-12-18");
  expect(ok(["2030-12-22"], "Søndag den 22. december")).toBe(true);
  expect(ok(["2030-12-22"], "på søndag")).toBe(true);
  expect(ok(["2030-12-22"], "22/12")).toBe(true);
  expect(ok(["2030-12-22"], "Lørdag den 22.")).toBe(false);
  expect(ok(["2030-12-22"], null)).toBe(false);
  expect(ok(["2030-12-17"], "17/12")).toBe(false);
  expect(ok(["2031-12-22"], "22/12")).toBe(false);
});
