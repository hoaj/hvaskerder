// Nuxt's page data (`script#__NUXT_DATA__`) is one flat list: an object's and a list's values are the places of their own
// values in it, a list that begins with a word ("Reactive") wraps the one value after it, and a negative number stands for
// what JSON has no word for (undefined).

/** The answers the page was built from (`data`), each under its own key; null when the page holds none. */
export function pageData(list: readonly unknown[]): Record<string, unknown> | null {
  const root = valueAt(list, 0, new Set()) as { data?: unknown } | null | undefined;
  return isObject(root?.data) ? root.data : null;
}

/** The first object in the data that has all of `keys`, with its values in place; null when there is none. */
export function findObject(list: readonly unknown[], keys: readonly string[]): unknown {
  const at = list.findIndex((x) => isObject(x) && keys.every((k) => k in x));
  return at < 0 ? null : valueAt(list, at, new Set());
}

const isObject = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

function valueAt(list: readonly unknown[], at: unknown, open: Set<number>): unknown {
  if (typeof at !== "number" || at < 0 || at >= list.length || open.has(at)) return undefined;
  const x = list[at];
  if (x === null || typeof x !== "object") return x;
  const inside = new Set(open).add(at);
  if (Array.isArray(x)) return typeof x[0] === "string" ? valueAt(list, x[1], inside) : x.map((i) => valueAt(list, i, inside));
  return Object.fromEntries(Object.entries(x).map(([k, i]) => [k, valueAt(list, i, inside)]));
}
