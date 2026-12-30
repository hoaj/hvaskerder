// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Signing up, paying, joining or sending anything to Ældre Sagen is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "aeldresagen",
  repo: "hoaj/hvaskerder",
  version: "0.80.0",
  generatedWith: "0.35.6",
  origin: "https://www.aeldresagen.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Plain public pages (operations/), no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  // Say what this client is, as yogo and the other sources do.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    // robots.txt closes these
    { path: "/soeg*", why: "robots.txt closes the site's search" },
    { path: "/*.aspx", why: "robots.txt closes these pages" },
    { path: "/*.ashx", why: "robots.txt closes these files" },
  ],
  accounts: async () => [],
});
