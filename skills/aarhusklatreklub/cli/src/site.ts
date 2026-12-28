// The site this CLI skill wraps. Public, no sign-in.
// The club's calendar is on Klubmodul, the system the club signs its members up with, so that is the origin. What an open
// Friday is, and what it costs, stands on the club's own front page, which operations/getFrontPage.ts reads (its `host`).
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Signing up, paying or joining the club is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "aarhusklatreklub",
  repo: "hoaj/hvaskerder",
  version: "0.76.0",
  generatedWith: "0.35.6",
  origin: "https://aarhusklatreklub.klub-modul.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // A public JSON call and a page (operations/); no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { path: "/cms/ProfilePlaygroundBooking.aspx*", why: "Klubmodul's robots.txt disallows it" },
    { path: "/api/*", why: "www.aarhusklatreklub.dk's robots.txt disallows it" },
  ],
  accounts: async () => [],
});
