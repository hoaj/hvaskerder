import "./page";
import { expect, test } from "bun:test";
import { bounded, BOX, mercator, TILED } from "../../web/view";

const [W, H] = [1000, 900];
/** What the map shows, west, south, east, north. */
const shown = ({ lng, lat, zoom }: { lng: number; lat: number; zoom: number }) => {
  const size = 512 * 2 ** zoom, at = mercator(lng, lat);
  const back = (x: number, y: number) => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
  const [w, n] = back(at.x - W / 2 / size, at.y - H / 2 / size), [e, s] = back(at.x + W / 2 / size, at.y + H / 2 / size);
  return [w!, s!, e!, n!];
};

test("zoomed out, the map is no wider than its box", () => {
  const b = bounded((BOX[0] + BOX[2]) / 2, (BOX[1] + BOX[3]) / 2, 3, W, H, BOX);
  const [w, s, e, n] = shown(b);
  expect(Math.max(e - w - (BOX[2] - BOX[0]), n - s - (BOX[3] - BOX[1]))).toBeCloseTo(0, 6);
});

test("a pin at the box's edge can come to the middle, as there are tiles past it", () => {
  const b = bounded(BOX[0] + 0.1, BOX[3], 13, W, H, BOX);
  expect(b.lat).toBeCloseTo(BOX[3], 6);
  expect(b.zoom).toBe(13);
});

test("never past the tiles", () => {
  for (const [lng, lat] of [[TILED[0] - 1, TILED[1] - 1], [TILED[2] + 1, TILED[3] + 1]]) {
    const [w, s, e, n] = shown(bounded(lng!, lat!, 12, W, H, BOX));
    expect(w).toBeGreaterThanOrEqual(TILED[0] - 1e-9);
    expect(s).toBeGreaterThanOrEqual(TILED[1] - 1e-9);
    expect(e).toBeLessThanOrEqual(TILED[2] + 1e-9);
    expect(n).toBeLessThanOrEqual(TILED[3] + 1e-9);
  }
});
