// A city's page with real events before it is live, at http://<city>.localhost:<port>: asks each of its sources once, as
// the collector does, without the analysis and without filing issues. The page fills meanwhile, and the pins come last:
// they are all there when it says "collected". Run again, it asks what is due. Needs the map data (get-map.ts).
//   bun server/scripts/try-city.ts <city> <DATA_DIR, a folder outside the repo> [port]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { cities, dirOf, type City } from "../cities";
import { createDays } from "../src/api";
import { createCollector } from "../src/collect/collector";
import { filerFor, filerFromEnv } from "../src/collect/issues";
import { createPages, createShared } from "../src/seo";
import { startServer } from "../src/server";
import { buildSite } from "../src/site";
import { Store } from "../src/store";

const [id = "", data, port = "8791"] = process.argv.slice(2);
const city = (cities as Partial<Record<string, City>>)[id];
if (!city || !data) throw new Error(`usage: bun server/scripts/try-city.ts <${Object.keys(cities).join("|")}> <DATA_DIR> [port]`);
const dir = dirOf(data, city);
mkdirSync(dir, { recursive: true });
const store = new Store(join(dir, "events.sqlite"), city);
const site = await buildSite();
const days = createDays(store);
startServer({ port: Number(port), log: () => {}, site, cities: { [city.id]: { days, pages: createPages(city, days), shared: createShared(city, site.pages[city.id], days) } } });
console.log(`http://${city.id}.localhost:${port}`);

const log = (evt: string, fields?: object) => console.log(evt, JSON.stringify(fields ?? {}).slice(0, 300));
// run by hand, so a second between askings is enough for Nominatim: the server's 15 are for a job that runs by itself
await createCollector({ store, stateRoot: join(dir, "state"), llm: null, geocodePauseMs: 1_500, log, filer: filerFor(city, filerFromEnv({}, log)) }).round();
console.log("collected");
