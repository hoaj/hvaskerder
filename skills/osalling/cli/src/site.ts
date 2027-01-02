// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Signing up, paying, donating or writing to Øsal Ling is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "osalling",
  repo: "hoaj/hvaskerder",
  version: "0.80.3",
  generatedWith: "0.35.6",
  origin: "https://www.osalling.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // A public page and the file it links to (operations/), no cookie or token needed.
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
    { path: "/api/*", why: "robots.txt closes the site's API" },
    { path: "/config*", why: "The site's back end is not for this CLI" },
    { path: "/search*", why: "robots.txt closes the site's search" },
    { path: "/account*", why: "robots.txt closes the accounts" },
  ],
  accounts: async () => [],
});
