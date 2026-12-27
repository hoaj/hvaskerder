// Pure helpers that turn a card in Københavns Folkeuniversitet's programme, and the talk's own page, into the command's row.
import { inCity } from "../../../../cities";

export const ORIGIN = "https://www.fukbh.dk";
/** The pause before each page after the first. Tests change it. */
export const timing = { pauseMs: 1000 };

export type Card = { url: string; title: string; subtitle: string | null; label: string | null; facts: string[] };
export type When = { date: string; time: string; endTime: string };
export type Place = { venue: string | null; address: string | null; room: string | null };

export type Row = {
  id: string;
  title: string;
  subject: string;
  date: string;
  time: string;
  endTime: string;
  venue: string | null;
  address: string | null;
  area: "kbh" | null;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const line = (s: string | null | undefined): string | null => (s ?? "").replace(/\s+/g, " ").trim() || null;

/** The parts of a talk's address: its subject, which may be inside another, and its own last part. */
export function pageOf(url: string): { area?: string; subject: string; slug: string } | null {
  const m = /^\/program\/(?:([a-z0-9-]+)\/)?([a-z0-9-]+)\/([^/?#]+)$/.exec(url);
  return m && { ...(m[1] && { area: m[1] }), subject: m[2]!, slug: m[3]! };
}

/** What the card says after a word of its list: "Pris: Kr. 200,-". */
export const factOf = (c: Card, name: string): string | null => line(c.facts.find((f) => f.startsWith(`${name}:`))?.slice(name.length + 1));

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
/** "tirsdag d. 12. januar 2027" */
const DAY = String.raw`^(?:\p{L}+ )?d\. (\d{1,2})\. (${MONTHS.join("|")}) (\d{4})`;
function dayOf(m: RegExpExecArray | null): string | null {
  const date = m && `${m[3]}-${String(MONTHS.indexOf(m[2]!) + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return date && isRealDate(date) ? date : null;
}

/** The day and the hours of what is held once; "course" for what ends on a later day, null when they cannot be read. */
export function whenOf(c: Card): When | "course" | null {
  const m = new RegExp(`${DAY} kl\\. (\\d\\d:\\d\\d) - (\\d\\d:\\d\\d)$`, "u").exec(factOf(c, "Startdato") ?? "");
  const [date, last] = [dayOf(m), dayOf(new RegExp(`${DAY}$`, "u").exec(factOf(c, "Slutdato") ?? ""))];
  if (!m || !date || !last) return null;
  return date === last ? { date, time: m[4]!, endTime: m[5]! } : "course";
}

export const matches = (c: Card, query: string | undefined): boolean => {
  const text = fold([c.title, c.subtitle, c.url, ...c.facts].join(" "));
  return fold(query ?? "").split(/\s+/).every((w) => text.includes(w));
};
export const isCancelled = (c: Card): boolean => /(?<!\p{L})aflyst(?!\p{L})/iu.test(`${c.title} ${c.label ?? ""}`);

/** The towns around the city, which a walk's meeting place may name: "Den gule bro ved Jægersborg Station". */
const AROUND = /(?<!\p{L})(?:gentofte|hellerup|jægers?borg|charlottenlund|ordrup|klampenborg|lyngby|virum|holte|gladsaxe|søborg|bagsværd|herlev|ballerup|rødovre|hvidovre|brøndby|glostrup|albertslund|tårnby|kastrup|dragør|roskilde|hillerød|helsingør|frederikssund|nivå)(?!\p{L})/iu;

/**
 * "Domkirkens Hus, Fiolstræde 4, 1171 København K Lokale: Festsalen, 1. sal": the house, its street and the room. A city
 * walk names no town, only where it starts: its row then has that as `venue`, and no address. "elsewhere" when it is
 * outside the city or online, null when it cannot be told.
 */
export function placeOf(words: string | null): Place | "elsewhere" | null {
  const [, where, room] = /^(.*?)(?:\s*(?:Lokale|Mødested):\s*(.*))?$/.exec(words ?? "")!;
  if (/^(?:online|zoom|teams)(?!\p{L})/iu.test(where!)) return "elsewhere";
  if (/^byvandring/i.test(where!) && AROUND.test(room ?? "")) return "elsewhere";
  if (/^byvandring/i.test(where!)) return room ? { venue: line(room), address: null, room: null } : null;
  const m = /^(.*\D),?\s+(\d{4})\s+(\p{L}[\p{L}. ]*?)\.?$/u.exec(where!);
  // Danmarks Tekniske Universitet is in Lyngby and Ballerup, also when it is a building with no postcode
  const own = m ? inCity("kbh", m[2]) : /^DTU(?!\p{L})/u.test(where!) ? false : null;
  if (own === false) return "elsewhere";
  if (own === null) return null;
  const parts = m![1]!.replace(/,\s*$/, "").split(/,\s*/);
  // the street is the last part that ends in a house number; a floor ("2.") may follow
  const at = parts.findLastIndex((p) => /\p{L}\.?\s+\d{1,3}\s?[A-Z]?(?:-\d+)?$/u.test(p));
  if (at === -1) return null;
  // with no comma between them the house's name stands before it: "Universitetsbiblioteket i Fiolstræde Fiolstræde 1"
  const both = at === 0 ? /^(.+)\s(\p{Lu}\p{L}*\s\d.*)$/u.exec(parts[0]!) : null;
  const house = both ? both[1]! : parts.slice(0, at).join(", ");
  return {
    // "CBS - Frederiksberg St. (Metro)" is the house and its station
    venue: line(house.replace(/\s-\s[^,]*\bSt\. \(Metro\)$/, "")),
    address: `${both ? both[2] : parts[at]}, ${m![2]} ${m![3]!.replace(/^Kbh\.?(?!\p{L})/u, "København")}`,
    room: line(room),
  };
}

/** "Kr. 200,-" */
export function priceOf(words: string | null): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const m = /^Kr\. (\d[\d.]*),-$/.exec(words ?? "");
  const priceDKK = m ? Number(m[1]!.replaceAll(".", "")) : null;
  return { priceDKK, free: priceDKK === null ? null : priceDKK === 0, priceText: priceDKK === 0 ? "Gratis" : words };
}

export function toRow(c: Card, when: When, place: Place, text: string[]): Row {
  const page = pageOf(c.url)!;
  return {
    id: page.slug,
    title: line(c.title)!,
    subject: page.area ?? page.subject,
    ...when,
    venue: place.venue,
    address: place.address,
    area: place.address ? "kbh" : null,
    ...priceOf(factOf(c, "Pris")),
    // no seat to be had: a waiting list, sold out, or closed
    soldOut: /venteliste|udsolgt|lukket for tilmelding/i.test(c.label ?? "") || null,
    cancelled: isCancelled(c),
    url: `${ORIGIN}${c.url}`,
    description: [line(c.subtitle), ...text, place.room && `Lokale: ${place.room}`].filter(Boolean).join("\n") || null,
  };
}
