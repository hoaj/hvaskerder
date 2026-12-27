// One bar's page as an Operation: the page's lines, matched against what lib/pages.ts says it must hold for each night.
import { z } from "zod";
import type { HtmlField } from "../runtime/html";
import { defineOperation } from "../runtime/operation";
import { closedOf, today } from "./days";
import { PAGES, type Night, type Page, type PageKey } from "./pages";

/** Says what it is. */
export const HEADERS = { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" };

/** "20", "20.00" or "20:00" as "20:00"; null for no hour of a day. */
export function clockOf(text: string | undefined): string | null {
  const m = /^(\d{1,2})(?:[.:](\d{2}))?$/.exec(text ?? "");
  return m && Number(m[1]) < 24 && Number(m[2] ?? 0) < 60 ? `${m[1]!.padStart(2, "0")}:${m[2] ?? "00"}` : null;
}

/** What the page says of one night. Null fields: the page does not say. */
export type Stated = { time: string | null; endTime: string | null; free: true | null; priceDKK: number | null; ageFrom: number | null; about: string | null };

/** What the page says of a night; null when it no longer holds the words that make it one, or states no hour that can be. */
function statedOf(night: Night, text: string): Stated | null {
  const said = night.says.exec(text);
  if (!said) return null;
  const time = clockOf(said.groups?.time);
  if (said.groups?.time && !time) return null;
  const number = (re: RegExp | undefined, group: string) => (re && Number(re.exec(text)?.groups?.[group])) || null;
  return {
    time,
    endTime: clockOf(said.groups?.end),
    free: night.free?.test(text) ? true : null,
    priceDKK: number(night.price, "price"),
    ageFrom: number(night.age, "age"),
    about: night.about?.exec(text)?.groups?.about?.replace(/^[●•\s]+/u, "").trim() || null,
  };
}

/** The page's lines without the blocks its builder (Elementor) hides on every screen: the bar has taken those down. */
export function visibleLines(lines: readonly string[], hidden: readonly (readonly string[])[]): string[] {
  const seen = [...lines];
  for (const block of hidden) {
    const at = block.length ? seen.findIndex((_, i) => block.every((l, n) => seen[i + n] === l)) : -1;
    if (at >= 0) seen.splice(at, block.length);
  }
  return seen;
}

type Picked = { lines: string[] | null; hidden: { lines: string[] | null }[] };
const read = (nights: Record<string, Night>) => (picked: unknown) => {
  const { lines, hidden } = picked as Picked;
  const seen = visibleLines(lines ?? [], hidden.map((h) => h.lines ?? []));
  const text = seen.join("\n");
  return { nights: Object.fromEntries(Object.entries(nights).map(([key, night]) => [key, statedOf(night, text)])), ...closedOf(seen, today()) };
};

const HIDDEN: HtmlField = { each: ".elementor-hidden-desktop.elementor-hidden-tablet.elementor-hidden-mobile", in: "body", fields: { lines: { css: ":scope", lines: true } } };
const span = z.object({ from: z.string(), to: z.string() });

/**
 * The page `key`. The Contract of the registry's Operation, which the daily check calls, wants every night of the table, all
 * that the table says of it and a notice of closing that is understood, so whatever a bar changes files an issue that names
 * it. `lenient` is the same request for `event list`, which gives what is still there: it wants one night of the page's.
 */
export function pageOperation(key: PageKey, { lenient = false } = {}) {
  const { url, nights } = PAGES[key] as Page;
  const { origin, host, pathname } = new URL(url);
  const need = <T extends z.ZodType>(wanted: unknown, type: T) => (wanted && !lenient ? (type as unknown as z.ZodNullable<T>) : type.nullable());
  const stated = (n: Night) =>
    need(true, z.object({ time: z.string().nullable(), endTime: z.string().nullable(), free: need(n.free, z.literal(true)), priceDKK: need(n.price, z.number()), ageFrom: need(n.age, z.number()), about: need(n.about, z.string()) }));
  return defineOperation({
    name: `GET ${host}${pathname}`,
    effect: "read",
    host: { origin, headers: HEADERS },
    rest: { method: "GET", path: pathname },
    html: { fields: { lines: { css: "body", lines: true }, hidden: HIDDEN } },
    variables: z.object({}),
    response: z.preprocess(
      read(nights),
      z
        .object({
          nights: z.object(Object.fromEntries(Object.entries(nights).map(([k, n]) => [k, stated(n)]))),
          closed: z.array(span),
          unclear: lenient ? z.string().nullable() : z.null(),
        })
        .superRefine((page, ctx) => {
          if (Object.values(page.nights).every((n) => n === null)) ctx.addIssue({ code: "custom", path: ["nights"], message: "the page no longer states any of its weekly nights" });
        }),
    ),
  });
}
