/**
 * Facebook: each page read on its own, at most every few hours, and kept from its last good reading.
 *
 * Signed out, Facebook answers a page with its sign-in page instead as often as the asking IP has asked lately,
 * whatever the browser looks like (measured 2026-12-06 over ~400 readings: a fresh IP is let through 46 times in
 * 48, the same IP after ~150 readings 1 in 3, and then not at all for at least half an hour; a datacenter IP
 * shared with others starts warm, and about half the dates read from Railway failed). So:
 *
 * - a page is read again READ_EVERY after a reading that worked and RETRY_AFTER after one that did not, which is a
 *   handful of readings a day instead of one per date and hour;
 * - a visit stops at the first failure, since every further reading only makes the IP warmer; the pages left are
 *   first the next time (oldest attempt first), so one page that never reads holds none of the others back. A page that
 *   Facebook answers it does not show (`input`: hidden from visitors who are not signed in, or gone) is no wall: the
 *   visit goes on, until three in a row, and from its second time the page is asked every READ_EVERY only;
 * - a page that fails twice in a row gets an issue. A walled one, which is routine, or one of three hidden in a row, which
 *   says something of Facebook and not of the page, gets it only once its events have left the map;
 * - a day is made of every page's last good events, KEEP_FOR at most, so a page Facebook walled this time keeps
 *   its events on the map instead of taking them off until the next reading that works;
 * - after a wall, on a page or an event's page, the server's own address rests for RETRY_AFTER (`walledUntil`, kept
 *   across restarts). With a proxy (FACEBOOK_PROXY) the pages are read through it meanwhile, and only a page that fails
 *   there too ends the visit (`heldUntil`); without one nothing is read. The own address goes first since the proxy
 *   bills by the gigabyte, and alone it is not enough: on 11-12 December 2026 it was let through about 5 pages in 10
 *   hours, 12 a day for 14 pages;
 * - a city's single events (`facebook-events.json`) are on their days from the server's start, as if a page had listed
 *   them, also while no page is due or Facebook rests (but not before any page has read);
 * - each event's own page (its text, end, price and ticket link) is read once, after the pages, at most one every
 *   EVENT_PAGE_EVERY, and never through the proxy.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { FacebookEvent } from "../../cities/city";
import { dedupe } from "./normalise";
import { itemsOf } from "./sources";
import type { Item } from "./types";

const HOUR = 3600_000;
/** Well within FRESH_FOR, so a page has a few tries more before its days count as old. */
export const READ_EVERY = 16 * HOUR;
export const RETRY_AFTER = 2 * HOUR;
/** A day is complete only while every page has a reading this young. */
export const FRESH_FOR = 24 * HOUR;
/** A page's events are shown this long after its last good reading, and dropped after. */
export const KEEP_FOR = 3 * 24 * HOUR;
/** Between two event pages: a backlog of a hundred takes most of a day, and a day's new events a few readings. */
export const EVENT_PAGE_EVERY = HOUR / 6;

/** One page's last good `event list`: when, the period it asked for, and its output. */
export interface Reading {
  at: number;
  from: string;
  to: string;
  output: { events?: unknown[]; unreadable?: number; total?: number; wholeBefore?: string | null };
}
export interface Attempt {
  at: number;
  ok: boolean;
  /** A failed one's kind (input, drift, network, ...). */
  kind?: string;
  /** How many times it has failed by itself since it last read: not a wall, nor one of three hidden pages in a row. */
  failed?: number;
}
export interface PagesState {
  readings: Record<string, Reading>;
  attempts: Record<string, Attempt>;
  /** Nothing is read from the server's own address before this time: the last wall, plus RETRY_AFTER. */
  walledUntil?: number;
  /** No page is read before this time, through the proxy either: the last page that failed, plus RETRY_AFTER. */
  heldUntil?: number;
}

/** The skill's command for one page over the website's dates. */
export const facebookArgs = (page: string, from: string, to: string): string[] => ["event", "list", "--page", page, "--from", from, "--to", to, "--limit", "300", "--include-cancelled"];

/** The pages to read now, the one tried longest ago first. */
export function pagesDue(pages: readonly string[], attempts: Record<string, Attempt>, now: number): string[] {
  return pages
    .filter((p) => {
      const a = attempts[p];
      return !a || now - a.at >= (a.ok || (a.kind === "input" && (a.failed ?? 0) > 1) ? READ_EVERY : RETRY_AFTER);
    })
    .sort((a, b) => (attempts[a]?.at ?? 0) - (attempts[b]?.at ?? 0));
}

/** A single event as the skill's `event list` gives one. */
const asListed = (e: FacebookEvent) => ({ ...e, area: null, cancelled: false, url: `https://www.facebook.com/events/${e.id}/` });

/**
 * Each date of the period, with the events every page's last good reading (KEEP_FOR at most) holds for it. Complete when
 * every page has a reading within FRESH_FOR that covers the date and is whole on it: nothing unreadable and nothing cut by
 * the limit. The day it was read on counts too: it lacks only what had already ended, and the age says whether new events
 * may be missing. A page whose reading stopped before its last event (`wholeBefore`)
 * does not count from the day of the last one read: reading it again soon would likely stop at the same place, so the
 * days past it are not old. A page Facebook hid twice in a row by itself is not waited for: it has its own issue, and
 * otherwise one hidden page would call every day old.
 */
export function daysOf(pages: readonly string[], readings: Record<string, Reading>, dates: readonly string[], now: number, single: readonly FacebookEvent[] = [], attempts: Record<string, Attempt> = {}): { date: string; items: Item[]; complete: boolean; covered: boolean }[] {
  const kept = pages.map((p) => readings[p]).filter((r): r is Reading => !!r && now - r.at <= KEEP_FOR);
  const whole = (r: Reading | undefined, date: string) =>
    !!r &&
    now - r.at <= FRESH_FOR &&
    r.from <= date &&
    date <= r.to &&
    (r.output.unreadable ?? 0) === 0 &&
    (r.output.events?.length ?? 0) >= (r.output.total ?? 0);
  return dates.map((date) => {
    const covering = kept.filter((r) => r.from <= date && date <= r.to);
    return {
      date,
      // a page's own row first: it knows a cancelled event
      items: dedupe([...covering.map((r) => r.output), { events: single.map(asListed) }].flatMap((o) => itemsOf("facebook", o, date))),
      complete: pages.every((p) => whole(readings[p], date) || (attempts[p]?.kind === "input" && (attempts[p]!.failed ?? 0) > 1)),
      // no reading asked for the date: there is nothing to say about it
      covered: covering.length > 0,
    };
  });
}

/** The pages whose events have left the map: the last attempt failed and no good reading is younger than KEEP_FOR. */
export function pagesGone(pages: readonly string[], state: PagesState, now: number): { page: string; kind: string }[] {
  return pages.flatMap((page) => {
    const a = state.attempts[page];
    const r = state.readings[page];
    return a && !a.ok && (!r || now - r.at > KEEP_FOR) ? [{ page, kind: a.kind ?? "bug" }] : [];
  });
}

/** The readings and attempts, kept in one file under the collector's state, so a restart does not ask every page again. */
export function pagesStore(file: string) {
  const state: PagesState = { readings: {}, attempts: {} };
  try {
    if (existsSync(file)) Object.assign(state, JSON.parse(readFileSync(file, "utf8")));
  } catch {
    // an unreadable file is a cold start: every page is read once, as on the first day
  }
  return {
    state,
    save(): void {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.tmp`, JSON.stringify(state));
      renameSync(`${file}.tmp`, file);
    },
  };
}
