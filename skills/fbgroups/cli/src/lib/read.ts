// The events a group's post announces, read by a model from its text: most posts are reports of a run or a meeting that
// has been, and once a week one says where and when the next is. The model gives the words the date comes from, and the code checks the date against the weekdays they name (dated).
import { z } from "zod";

export interface Llm {
  baseUrl: string;
  apiKey: string;
  model: string;
}
type Env = Record<string, string | undefined>;

/** The website's model settings (server/README.md): the text model its analysis uses. Null without a key. */
export const llmFrom = (env: Env): Llm | null =>
  env.LLM_API_KEY ? { apiKey: env.LLM_API_KEY, baseUrl: env.LLM_BASE_URL ?? "https://api.deepinfra.com/v1/openai", model: env.LLM_MODEL ?? "deepseek-ai/DeepSeek-V4-Flash" } : null;

/** Raised when the prompt or the answer's shape changes, so every post is read again. */
export const PROMPT_VERSION = 1;
/** An event on more dates than this is left out: a season's plan, not one time. */
export const MAX_DATES = 3;
const DAY = 86_400_000;
/** No post announces an event further ahead: such a date is a misread year. */
const AHEAD = 120;

const PROMPT = `You read one post in a public Facebook group where a club or a community in Denmark announces what it does (a running club's group runs, say), and answer with one JSON object, nothing else:
{"events": [{"title": string, "dates": [string], "dateWords": string, "time": string|null, "endTime": string|null, "venue": string|null, "price": number|null, "free": boolean|null, "cancelled": boolean, "words": string}]}

An event is something people come to at a set time on a date the post gives, after the day of posting or on it: a group run, a walk, a meeting, a race, a social evening. List every one the post announces, each once. Not events, so left out: a report of a run or a meeting that has been ("tak for i dag", "dagens tur", "vi var 20"), photos, results, a question, a greeting, an advert, a plan of a whole season, and anything whose date the text does not give. Then "events" is [].
title: short, what it is, as the group names it, without date, price or place, never the post's headline or greeting ("Fællestræning: 16 km til Charlottenlund", "Søndagsløb").
dates: each date it is on, YYYY-MM-DD, looked up in the calendar in the message: "på søndag" is the first Sunday after the day of posting, "i dag" the day of posting. A date with no year is the first such date on or after the day of posting. Never guess a date.
dateWords: the words that give the date, copied from the text ("Søndag den 3. januar").
time and endTime: when it starts and ends, "HH:MM" in 24 hours, when the post says; else null.
venue: where it starts, as the post names it ("Østerbro Stadion"); null when the post does not say.
price: the lowest price in DKK for one, when it says; else null. free: true when the post says going is free, false when it costs, else null.
cancelled: true when the post says this event is cancelled or moved away from the date ("aflyst", "cancelled", "udsat"); else false. A cancelled event is listed too, on its date.
words: the post's own words about this event, copied from the text, at most 300 characters.`;

const text = z.string().trim().nullish().transform((s) => s || null);
const clock = z.string().nullish().transform((s) => (s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : null));
const event = z.object({
  title: z.string().trim().min(1),
  dates: z.array(z.string()),
  dateWords: text,
  time: clock,
  endTime: clock,
  venue: text,
  price: z.number().nullable().catch(null),
  free: z.boolean().nullable().catch(null),
  cancelled: z.boolean().catch(false),
  words: text,
});
export type PostEvent = z.output<typeof event>;
const answer = z.object({ events: z.array(z.unknown()) });

const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);
export const copenhagen = (t: number | string): string => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const WEEKDAYS = [/\bsun(?:day)?s?\b|\bsøn(?:dag)?\b/i, /\bmon(?:day)?s?\b|\bman(?:dag)?\b/i, /\btues?(?:day)?s?\b|\btir(?:s?dag)?\b/i, /\bwed(?:nesday)?s?\b|\bons(?:dag)?\b/i, /\bthu(?:rs?(?:day)?)?s?\b|\btors?(?:dag)?\b/i, /\bfri(?:day)?s?\b|\bfre(?:dag)?\b/i, /\bsat(?:urday)?s?\b|\blør(?:dag)?\b/i];

/** Six weeks from the Monday before the posting, each with its week number: a model looks a weekday up more surely than it counts. */
function calendar(posted: string): string {
  const day = Date.parse(posted);
  const monday = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 6 }, (_, w) => {
    const start = monday + w * 7 * DAY;
    const thursday = new Date(start + 3 * DAY);
    const week = Math.ceil(((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
    return `week ${week}: ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => `${d} ${iso(start + i * DAY)}`).join(" ")}`;
  }).join("\n");
}

/**
 * Whether the event's dates can be true: real ones, from the day of posting on, few, with words that give them; and
 * when those words name weekdays, the first and the last date fall on one of them.
 */
export function dated(e: PostEvent, posted: string): boolean {
  const { dates, dateWords } = e;
  if (!dateWords || !dates.length || dates.length > MAX_DATES) return false;
  const last = iso(Date.parse(posted) + AHEAD * DAY);
  if (!dates.every((d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && iso(Date.parse(d)) === d && d >= posted && d <= last)) return false;
  if (!WEEKDAYS.some((w) => w.test(dateWords))) return true;
  const sorted = [...dates].sort();
  return [sorted[0]!, sorted.at(-1)!].every((d) => WEEKDAYS[new Date(d).getUTCDay()]!.test(dateWords));
}

const MODEL_MS = 60_000;

/** Asks the model for a post's events and keeps those whose dates can be true. Throws when it cannot be asked. */
export async function readEvents(llm: Llm, group: string, post: { time: string; text: string | null }): Promise<PostEvent[]> {
  if (!post.text?.trim()) return [];
  const posted = copenhagen(post.time);
  const weekday = new Date(posted).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${llm.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: llm.model, temperature: 0, max_tokens: 2000, response_format: { type: "json_object" },
      messages: [{ role: "system", content: PROMPT }, { role: "user", content: `Posted: ${weekday} ${posted}\nGroup: ${group}\nCalendar:\n${calendar(posted)}\nText:\n${post.text}` }],
    }),
    signal: AbortSignal.timeout(MODEL_MS),
  });
  if (!res.ok) throw new Error(`the model answered ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  // one event the model gave no title or dates costs that event, not the post's others
  return answer.parse(JSON.parse(body.choices?.[0]?.message?.content ?? "")).events.flatMap((e) => event.safeParse(e).data ?? []).filter((e) => dated(e, posted));
}
