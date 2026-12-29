import { expect, test } from "bun:test";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import "./page";

test("the map leaves out ramparts, farms and old districts' names, and keeps the city's own", async () => {
  // the page's modules ask it at once, and there is no page here
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  const { known } = await import("../../web/maplibre");
  const shown = (kind: string, kind_detail: string, name: string) =>
    featureFilter(known(["in", "kind", kind]), "filter").filter({ zoom: 14 } as any, { type: 1, properties: { kind, kind_detail, name } } as any);
  expect([shown("locality", "locality", "Fyns Ravelin"), shown("locality", "locality", "Quinti Lynette"), shown("locality", "farm", "Rågård"), shown("macrohood", "quarter", "Vestervold"), shown("locality", "town", "Sundbyerne"), shown("island", "", "Bjørnsholm")]).toEqual([false, false, false, false, false, false]);
  expect([shown("neighbourhood", "suburb", "Christianshavn"), shown("macrohood", "quarter", "Holmen"), shown("locality", "town", "Frederiksberg"), shown("neighbourhood", "neighbourhood", "Sluseholmen"), shown("island", "", "Amager")]).toEqual([true, true, true, true, true]);
});

test("zoomed in close the map names the streets, and still has no road numbers, arrows, shops or house numbers", async () => {
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  const { style } = await import("../../web/maplibre");
  const { FONT } = await import("../../web/map");
  const layers = style(false).layers as any[];
  const streets = layers.filter((l) => l.id.startsWith("roads_labels_"));
  expect(streets.map((l) => [l.id, l.minzoom, l.layout["text-font"]])).toEqual([["roads_labels_minor", 15, FONT], ["roads_labels_major", 14, FONT]]);
  expect(layers.filter((l) => /^(pois|address_label|roads_(oneway|shields))$/.test(l.id))).toEqual([]);
});

test("the dark map is the light one in other colours: the same layers, in the same order, with the same filters", async () => {
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  const { style } = await import("../../web/maplibre");
  const shape = (dark: boolean) => style(dark).layers.map((l: any) => [l.id, l.type, l.minzoom, l.maxzoom, l.filter]);
  expect(shape(true)).toEqual(shape(false));
  expect(style(true).layers).not.toEqual(style(false).layers);
});

test("the page's land, seen where the picture does not reach, is the map's", async () => {
  const { style } = await import("../../web/maplibre");
  const css = await Bun.file(`${import.meta.dir}/../../web/style.css`).text();
  const lands = [...css.matchAll(/--land: (#[0-9a-f]{6});/g)].map((m) => m[1]);
  expect(lands).toEqual([false, true].map((dark) => (style(dark).layers.find((l) => l.id === "background") as any).paint["background-color"]));
});

test("the dark map's streets, water, parks and buildings stand apart from its land", async () => {
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  const { DARK } = await import("../../web/maplibre");
  // WCAG's contrast ratio of two colours
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  const land = DARK.earth as string;
  const least = { highway: 2.5, major: 2, minor_a: 2, minor_b: 1.5, other: 1.3, water: 1.5, park_a: 1.4, wood_a: 1.3, buildings: 1.2 } as const;
  const found = Object.fromEntries(Object.keys(least).map((k) => [k, Math.round(ratio(DARK[k as keyof typeof DARK] as string, land) * 100) / 100]));
  for (const [k, min] of Object.entries(least)) expect([k, found[k]! >= min]).toEqual([k, true]);
  // and the roads stay quieter than the names of the city's parts
  expect(ratio(DARK.highway as string, land)).toBeLessThan(ratio(DARK.subplace_label as string, land));
});

test("on the dark map the S-tog and Metro lines stand apart from the roads they run along", async () => {
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  const { DARK } = await import("../../web/maplibre");
  const { tracks } = await import("../../web/map");
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (c: number[]) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  for (const line of tracks(true)) {
    const paint = line.paint as any;
    for (const road of ["major", "minor_a"] as const) {
      const under = rgb(DARK[road] as string);
      // the line as it is seen, over the road
      const seen = rgb(paint["line-color"]).map((c, i) => c * paint["line-opacity"] + under[i]! * (1 - paint["line-opacity"]));
      expect([line.id, road, ratio(seen, under) >= 1.3]).toEqual([line.id, road, true]);
    }
  }
});

test("outside the city's map the location button says so: the map tells the page the visitor is away, not that they said no", async () => {
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  (globalThis as any).document.documentElement ??= { dataset: {} };
  const { wire } = await import("../../web/map");
  const on: Record<string, (e: { code?: number }) => void> = {};
  class GeolocateControl { on(type: string, f: (e: { code?: number }) => void) { on[type] = f; } }
  // a map that takes any call and does nothing, at zoom 12
  const noop: any = new Proxy(() => noop, { get: (_, k) => (k === "getZoom" ? () => 12 : noop), apply: () => noop });
  const calls: [boolean, boolean][] = [];
  wire({ GeolocateControl } as any, noop, { dataset: {}, style: { setProperty() {} } } as any, { onLocated: (...a: [boolean, boolean]) => calls.push(a) } as any, () => ({}) as any);
  on.outofmaxbounds!({}), on.geolocate!({}), on.error!({ code: 1 }), on.error!({ code: 3 });
  expect(calls).toEqual([[false, true], [false, false], [true, false], [false, false]]);
});

test("the note outside the city names the city in both languages", async () => {
  const { da, en } = await import("../../web/i18n");
  const c = { short: "svendborg", name: "Svendborg", at: "i Svendborg", around: "" };
  expect([da.notHere(c), da.onlyHere]).toEqual(["Du er ikke i Svendborg", "Din placering vises kun i den by, du er i."]);
  expect(en.notHere({ ...c, at: "in Svendborg" })).toBe("You are not in Svendborg");
});

test("one pin framed alone is kept in the middle as the sheet changes the map's height, until the visitor moves the map", async () => {
  (globalThis as any).window ??= globalThis;
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  const { wire } = await import("../../web/map");
  const calls: string[] = [];
  let moving = false;
  const on: Record<string, ((e: object) => void)[]> = {};
  const noop: any = new Proxy(() => noop, { get: (_, k) => (k === "getZoom" ? () => 12 : noop), apply: () => noop });
  const fake: any = new Proxy({
    on: (type: string, f: (e: object) => void) => (on[type] ??= []).push(f),
    isMoving: () => moving,
    fitBounds: () => calls.push("fit"),
    panBy: () => calls.push("pan"),
  } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? noop[k] });
  class GeolocateControl { on() {} }
  const map = wire({ GeolocateControl } as any, fake, { dataset: {}, style: { setProperty() {} } } as any, { padding: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) } as any, () => ({}) as any);
  const after = (f: () => void) => (f(), calls.splice(0));
  map.frame([12.5, 55.6, 12.6, 55.7], "filter");
  calls.splice(0);
  expect(after(() => map.resize(-39))).toEqual(["pan"]);
  map.frame([12.57, 55.68, 12.57, 55.68], "filter");
  calls.splice(0);
  expect(after(() => map.resize(-39))).toEqual(["fit"]);
  // while the sheet is dragged the map reaches under it: the middle of it would be behind the sheet
  expect(after(() => map.resize(500, true))).toEqual(["pan"]);
  for (const f of on.movestart!) f({ originalEvent: {} });
  expect(after(() => map.resize(39))).toEqual(["pan"]);
  // not while it moves somewhere: a pan would stop it half way
  moving = true;
  expect(after(() => map.resize(39))).toEqual([]);
});

test("a closed card takes the map back to all the pins, unless the visitor has moved it since, until a filter frames them again", async () => {
  (globalThis as any).window ??= globalThis;
  globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  (globalThis as any).location ??= { origin: "http://localhost" };
  const { wire } = await import("../../web/map");
  const calls: string[] = [];
  const on: Record<string, ((e: object) => void)[]> = {};
  const noop: any = new Proxy(() => noop, { get: (_, k) => (k === "getZoom" ? () => 12 : noop), apply: () => noop });
  const fake: any = new Proxy({ on: (type: string, f: (e: object) => void) => (on[type] ??= []).push(f), fitBounds: () => calls.push("fit") } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? noop[k] });
  class GeolocateControl { on() {} }
  const map = wire({ GeolocateControl } as any, fake, { dataset: {}, style: { setProperty() {} } } as any, { padding: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) } as any, () => ({}) as any);
  const box = [12.5, 55.6, 12.6, 55.7] as [number, number, number, number];
  const after = (f: () => void) => (f(), calls.splice(0));
  expect(after(() => map.frame(box, "back"))).toEqual(["fit"]);
  // the map moved by the page itself, to a pressed pin, is not the visitor's move
  for (const f of on.movestart!) f({});
  expect(after(() => map.frame(box, "back"))).toEqual(["fit"]);
  for (const f of on.movestart!) f({ originalEvent: {} });
  expect(after(() => map.frame(box, "back"))).toEqual([]);
  expect(after(() => map.frame(box, "filter"))).toEqual(["fit"]);
  expect(after(() => map.frame(box, "back"))).toEqual(["fit"]);
});
