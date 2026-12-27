import type { GeoJson } from "../cities/city";

type Point = [number, number];

/**
 * The border of the areas together, the edge of where events are collected: each area's edges that no other area has.
 * The areas' files are cleaned so that neighbours share their points (scripts/make-areas.ts, make-boundary.ts). Each run
 * of such edges along a ring is one line, so that a dashed line is dashed evenly.
 */
export function outline(areas: GeoJson): GeoJson {
  const key = (a: Point, b: Point) => (a.join() < b.join() ? `${a}|${b}` : `${b}|${a}`);
  const rings: Point[][] = areas.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat());
  const uses = new Map<string, number>();
  for (const ring of rings) for (let i = 1; i < ring.length; i++) uses.set(key(ring[i - 1]!, ring[i]!), (uses.get(key(ring[i - 1]!, ring[i]!)) ?? 0) + 1);
  const lines: Point[][] = [];
  for (const ring of rings) {
    const runs: Point[][] = [];
    let run: Point[] | null = null;
    for (let i = 1; i < ring.length; i++) {
      if (uses.get(key(ring[i - 1]!, ring[i]!)) !== 1) run = null;
      else if (run) run.push(ring[i]!);
      else runs.push((run = [ring[i - 1]!, ring[i]!]));
    }
    // a ring is closed: a run that ends where it began goes on into the first
    if (runs.length > 1 && run && runs[0]![0] === ring[0]) runs[0] = [...runs.pop()!, ...runs[0]!.slice(1)];
    lines.push(...runs);
  }
  return { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines } }] };
}
