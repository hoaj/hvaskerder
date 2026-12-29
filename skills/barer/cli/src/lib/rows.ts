// The command's row, from a weekly night on one of its days or from a card in Café Smagløs's list of concerts.
import type { CityId } from "../../../../cities";
import { isRealDate } from "./days";
import type { Stated } from "./page";
import { PAGES, type Night, type PageKey } from "./pages";

export type Row = {
  id: string;
  title: string;
  category: Night["category"];
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string;
  area: CityId;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  ageFrom: number | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  ticketUrl: null;
  description: string | null;
};

export function nightRow(key: PageKey, night: string, stated: Stated, date: string): Row {
  const { city, venue, address, url: page, nights } = PAGES[key];
  const { title, category, url = page } = (nights as Record<string, Night>)[night]!;
  const { time, endTime, free, priceDKK, ageFrom, about } = stated;
  return {
    id: `${key}-${night}-${date}`,
    title,
    category,
    date,
    time,
    endTime,
    venue,
    address,
    area: city,
    priceDKK: free ? 0 : priceDKK,
    free: free ?? (priceDKK ? false : null),
    priceText: free ? "Gratis" : priceDKK ? `${priceDKK} kr.` : null,
    ageFrom,
    soldOut: null,
    cancelled: false,
    url,
    ticketUrl: null,
    description: about,
  };
}

export type Card = { href: string | null; title: string | null; calendarLink: string | null; lines: string[] | null };

/** `20270112T190000Z` as "2027-01-12 20:00" in Copenhagen. */
const copenhagen = (stamp: string) => {
  const at = new Date(stamp.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, "$1-$2-$3T$4:$5:$6Z"));
  return Number.isNaN(at.getTime()) ? null : at.toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" }).slice(0, 16);
};
const SOLD_OUT = /(?<!\p{L})(?:udsolgt|sold[\s-]?out)(?!\p{L})/iu;
const CANCELLED = /(?<!\p{L})(?:aflyst|udskudt|cancell?ed|postponed)(?!\p{L})/iu;
const STATUS = new RegExp(String.raw`^\W*(?:${SOLD_OUT.source}|${CANCELLED.source})[\s!:)\]–—|/-]*|[\s(\[–—|/-]*(?:${SOLD_OUT.source}|${CANCELLED.source})\W*$`, "giu");
/** "Trinelise Væring | Live på Café Smagløs", "ZUMBACH // Café Smagløs – Aarhus": the place is no part of the name. */
const PLACE_TAIL = /\s*(?:[|–—]|\/\/|\s-\s)[^|–—]*Caf[eé] Smagløs(?:\s*[–-]\s*Aarhus)?\s*$/iu;
const FREE = /(?<!\p{L})(?:gratis|fri)\s+(?:entr[eé]|adgang)(?!\p{L})/iu;
/** Not for everyone. */
export const isPrivate = (title: string) => /(?<!\p{L})(?:lukket|privat\p{L}*)\s+(?:selskab|fest|arrangement)/iu.test(title);

/** One concert; null for a card with no readable link, title or start, which the command counts as unreadable. */
export function concertRow(card: Card): Row | null {
  const slug = /^\/koncerter\/([^/?#]+)$/.exec(card.href ?? "")?.[1];
  const [start, end] = (/[?&]dates=(\d{8}T\d{6}Z)(?:\/|%2F)(\d{8}T\d{6}Z)/i.exec(card.calendarLink ?? "") ?? []).slice(1).map(copenhagen);
  const shown = (card.title ?? "").replace(/\s*\(copy\)\s*$/i, "").trim();
  const title = shown.replace(STATUS, "").replace(PLACE_TAIL, "").trim();
  if (!slug || !start || !title || !isRealDate(start.slice(0, 10))) return null;
  const description = (card.lines ?? []).join("\n") || null;
  const free = FREE.test(description ?? "");
  const { venue, address } = PAGES.smagloesquiz;
  return {
    id: `smagloes-${slug}`,
    title,
    category: "Koncert",
    date: start.slice(0, 10),
    time: start.slice(11),
    endTime: end?.slice(11) ?? null,
    venue,
    address,
    area: "aarhus",
    priceDKK: free ? 0 : null,
    free: free || null,
    priceText: free ? "Gratis entré" : null,
    ageFrom: null,
    soldOut: SOLD_OUT.test(shown) || null,
    cancelled: CANCELLED.test(shown),
    url: `https://www.cafesmaglos.com/koncerter/${slug}`,
    ticketUrl: null,
    description,
  };
}
