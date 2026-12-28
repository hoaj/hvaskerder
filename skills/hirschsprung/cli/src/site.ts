// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying a ticket, signing up or sending anything to Den Hirschsprungske Samling is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "hirschsprung",
  repo: "hoaj/hvaskerder",
  version: "0.76.0",
  generatedWith: "0.35.6",
  origin: "https://www.hirschsprung.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Server-rendered pages. No cookie or token needed; robots.txt forbids nothing.
  bootstrap: async () => ({ headers: {} }),
  // Says what it is.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
  ],
  accounts: async () => [],
});
