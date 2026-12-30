// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Booking a room or a ticket, signing up or writing to Dokk1 is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "dokk1",
  repo: "hoaj/hvaskerder",
  version: "0.79.1",
  generatedWith: "0.35.6",
  origin: "https://dokk1.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // The calendar's server-rendered pages (operations/), no cookie or token needed.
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
    { path: "/search*", why: "robots.txt closes the site's search" },
    { path: "/admin*", why: "The site's Drupal admin is not for this CLI" },
    { path: "/user*", why: "The site's Drupal sign-in is not for this CLI" },
  ],
  accounts: async () => [],
});
