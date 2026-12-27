// The sites this CLI skill wraps: a small website for each bar. Public, no sign-in. The origin is Café Smagløs's, whose list
// of concerts is read; each weekly night's page is on its bar's own host (lib/page.ts).
import { defineSite, type Auth } from "./runtime/site";
import { HEADERS } from "./lib/page";

const WRITES = "Booking a table, signing up or sending anything to a bar is the user's own, on its site";
const ROBOTS = "Café Smagløs's robots.txt disallows it, and no Task needs it";

export default defineSite({
  plugin: "hvaskerder",
  skill: "aarhusbarer",
  repo: "hoaj/hvaskerder",
  version: "0.75.0",
  generatedWith: "0.35.6",
  origin: "https://www.cafesmaglos.com",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`: it
  // is what tells that a bar has changed its programme.
  dailyCheck: true,
  // Server-rendered pages: no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  headers: HEADERS,
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    ...["/api/*", "/search*", "/config*", "/account*", "/commerce/*", "/static/*"].map((path) => ({ path, why: ROBOTS })),
  ],
  accounts: async () => [],
});
