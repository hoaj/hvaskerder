// The site this CLI skill wraps. Public, no sign-in, but its API answers only a key of one's own (lib/key.ts).
import { apiKey } from "./lib/key";
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "The database is only read: an organiser enters and corrects events on its own pages, signed in";
const ADMIN = "The database's sign-in, registration and admin pages are the organisers' own";

export default defineSite({
  plugin: "hvaskerder",
  skill: "detskeriaarhus",
  repo: "hoaj/hvaskerder",
  version: "0.75.0",
  generatedWith: "0.35.6",
  origin: "https://api.detskeriaarhus.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Off: GitHub's runner has no key. The website's collection reports Drift.
  dailyCheck: false,
  bootstrap: async () => ({ headers: { "x-api-key": apiKey() } }),
  // Says what it is.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { path: "/admin*", why: ADMIN },
  ],
  accounts: async () => [],
});
