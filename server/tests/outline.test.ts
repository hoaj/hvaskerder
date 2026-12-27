import { expect, test } from "bun:test";
import { outline } from "../src/outline";
import { cities } from "../cities";

const square = (x: number, y: number) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] } });
const lines = (g: ReturnType<typeof outline>) => g.features[0]!.geometry.coordinates as number[][][];

test("the border of areas side by side leaves out the edge they share", () => {
  const got = lines(outline({ type: "FeatureCollection", features: [square(0, 0), square(1, 0)] }));
  const edges = got.flatMap((l) => l.slice(1).map((p, i) => [l[i]!, p]));
  expect(edges).toHaveLength(6);
  expect(edges.filter(([a, b]) => a![0] === 1 && b![0] === 1)).toEqual([]);
});

test("one area alone is its own border", () => {
  expect(lines(outline({ type: "FeatureCollection", features: [square(0, 0)] }))).toEqual([square(0, 0).geometry.coordinates[0]!]);
});

test("each city's border is only its outer edge: Copenhagen's districts share theirs", () => {
  for (const city of Object.values(cities)) {
    const edges = lines(outline(city.drawn.areas)).reduce((n, l) => n + l.length - 1, 0);
    const all = city.drawn.areas.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat() as number[][][]).reduce((n, r) => n + r.length - 1, 0);
    expect(edges).toBeGreaterThan(0);
    if (city.drawn.areas.features.length === 1) expect(edges).toBe(all);
    else expect(edges).toBeLessThan(all * 0.6);
  }
});

test("each city's border is drawn over land only: some of its outline, never all", () => {
  const length = (ls: number[][][]) => ls.reduce((n, l) => n + l.slice(1).reduce((m, b, i) => m + Math.hypot(b[0]! - l[i]![0]!, b[1]! - l[i]![1]!), 0), 0);
  for (const city of Object.values(cities)) {
    const border = length(city.drawn.border.features[0]!.geometry.coordinates), all = length(outline(city.drawn.areas).features[0]!.geometry.coordinates);
    expect(border).toBeGreaterThan(all * 0.1);
    expect(border).toBeLessThan(all * 0.9);
  }
});
