// Remakes server/cities/<city>/border.geojson, the line the map draws around where events are collected: the areas'
// outline (src/outline.ts) where it runs over land, without the coasts, which the map shows by themselves. A piece of it
// is a coast when the tiles' land (their `earth` layer, which has no sea in it) is not there just outside it. Run it again
// when the areas or the map data change. Needs the map data (get-map.ts).
//   bun server/scripts/make-border.ts <city>
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { PMTiles, type RangeResponse, type Source } from "pmtiles";
import { join } from "node:path";
import { cities, type City } from "../cities";
import { outline } from "../src/outline";

type Point = [number, number];
const city = (cities as Partial<Record<string, City>>)[process.argv[2] ?? ""];
if (!city) throw new Error(`usage: bun server/scripts/make-border.ts <${Object.keys(cities).join("|")}>`);

/** Pieces no longer than this, each looked at by itself. */
const PIECE = 100;
/** How far outside a piece the land is looked for: the areas' coasts and the tiles' lie a little apart. */
const OUT = [40, 120];
/** For most of a run, the areas must still be this far inside it, and not again OUT's last outside it: a thin strip of the city, or a slit between two of its areas (one at Sydhavn, 20 m), is no border to show. One piece's own zigzag may fail it. */
const IN = 150;
/** The tiles' zoom whose land is used. */
const Z = 14;

const file = Bun.file(join(import.meta.dir, "..", "map", city.id, city.map.tiles));
const source: Source = { getKey: () => city.map.tiles, getBytes: async (offset, length): Promise<RangeResponse> => ({ data: await file.slice(offset, offset + length).arrayBuffer() }) };
const tiles = new PMTiles(source);

/** The land's rings in a tile, by the tile. */
const land = new Map<string, Point[][]>();
async function landAt(x: number, y: number): Promise<Point[][]> {
  const key = `${x}/${y}`;
  if (!land.has(key)) {
    const got = await tiles.getZxy(Z, x, y);
    const layer = got && new VectorTile(new Pbf(new Uint8Array(got.data))).layers.earth;
    const rings: Point[][] = [];
    for (let i = 0; layer && i < layer.length; i++) {
      const g = layer.feature(i).toGeoJSON(x, y, Z).geometry;
      if (g.type === "Polygon") rings.push(...(g.coordinates as Point[][]));
      if (g.type === "MultiPolygon") rings.push(...(g.coordinates as Point[][][]).flat());
    }
    land.set(key, rings);
  }
  return land.get(key)!;
}
/** Even-odd over every ring, so that holes are out. */
const inside = ([x, y]: Point, rings: Point[][]) => {
  let n = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i]![1] > y !== r[j]![1] > y && x < ((r[j]![0] - r[i]![0]) * (y - r[i]![1])) / (r[j]![1] - r[i]![1]) + r[i]![0]) n = !n;
  return n;
};
async function onLand([lng, lat]: Point): Promise<boolean> {
  const n = 2 ** Z, x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  return inside([lng, lat], await landAt(x, y));
}

const areas = city.drawn.areas.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat() as Point[][]);
const metres = (lat: number) => ({ lng: 111_320 * Math.cos((lat * Math.PI) / 180), lat: 111_320 });
const lines: Point[][] = [];
/** Of each line, by the line: its pieces, and those that are wide on both sides (IN). */
const deep = new Map<Point[], { pieces: number; deep: number }>();
for (const line of outline(city.drawn.areas).features[0]!.geometry.coordinates as Point[][]) {
  let run: Point[] | null = null;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const m = metres(a[1]);
    const dx = (b[0] - a[0]) * m.lng, dy = (b[1] - a[1]) * m.lat, length = Math.hypot(dx, dy);
    const pieces = Math.max(1, Math.ceil(length / PIECE));
    for (let k = 0; k < pieces; k++) {
      const p = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [from, to, mid] = [p(k / pieces), p((k + 1) / pieces), p((k + 0.5) / pieces)];
      // a step to one side: outside is the side that is not in the areas
      const side = (d: number): Point => [mid[0] + (-dy / length) * (d / m.lng), mid[1] + (dx / length) * (d / m.lat)];
      const sign = inside(side(5), areas) ? -1 : 1;
      let ashore = true;
      for (const d of OUT) if (!(await onLand(side(sign * d)))) ashore = false;
      if (!ashore) run = null;
      else if (run) run.push(to);
      else lines.push((run = [from, to]));
      if (run) {
        const d = deep.get(run) ?? { pieces: 0, deep: 0 };
        deep.set(run, { pieces: d.pieces + 1, deep: d.deep + (inside(side(-sign * IN), areas) && !inside(side(sign * OUT.at(-1)!), areas) ? 1 : 0) });
      }
    }
  }
}
/** Shorter bits are where the areas' coasts and the tiles' lie apart, at piers and harbours: specks, not a border. */
const SHORTEST = 1000;
const long = (l: Point[]) => l.slice(1).reduce((n, b, i) => n + Math.hypot((b[0] - l[i]![0]) * metres(b[1]).lng, (b[1] - l[i]![1]) * metres(b[1]).lat), 0) >= SHORTEST;
lines.splice(0, lines.length, ...lines.filter((l) => long(l) && deep.get(l)!.deep * 2 > deep.get(l)!.pieces));
const round = (p: Point) => p.map((v) => Math.round(v * 1e5) / 1e5);
const out = join(import.meta.dir, "..", "cities", city.id, "border.geojson");
await Bun.write(out, `${JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines.map((l) => l.map(round)) } }] })}\n`);
console.log(`${out}: ${lines.length} lines`);
