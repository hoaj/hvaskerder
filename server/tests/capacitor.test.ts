/** The page (server/) imports the Capacitor packages whose native side the app (app/) carries: their major versions must be the same. */
import { expect, test } from "bun:test";
import app from "../../app/package.json";
import server from "../package.json";

const capacitor = (p: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }) =>
  Object.fromEntries(Object.entries({ ...p.dependencies, ...p.devDependencies }).filter(([name]) => name.startsWith("@capacitor/")).map(([name, version]) => [name, version.match(/\d+/)![0]]));

test("server/ and app/ name the same major versions of every Capacitor package", () => {
  const native = capacitor(app), page = capacitor(server);
  expect(page["@capacitor/core"]).toBeDefined();
  // every package of the page's has its native side in the app
  for (const [name, major] of Object.entries(page)) expect([name, native[name]]).toEqual([name, major]);
});
