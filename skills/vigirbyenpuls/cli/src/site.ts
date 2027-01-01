// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying a ticket, signing up or sending anything to the halls is the user's own, on the site";
const ROBOTS = "the site's robots.txt disallows it";

export default defineSite({
  plugin: "hvaskerder",
  skill: "vigirbyenpuls",
  repo: "hoaj/hvaskerder",
  version: "0.80.2",
  generatedWith: "0.35.6",
  origin: "https://vigirbyenpuls.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Server-rendered pages and the sitemap (operations/); no cookie or token needed. The ticket shop, computicket.dk, is
  // never read: its robots.txt disallows every path.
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
    { path: "/umbraco*", why: ROBOTS },
    { path: "/config/*", why: ROBOTS },
    { path: "/bin/*", why: ROBOTS },
    { path: "/usercontrols/*", why: ROBOTS },
    { path: "/aspnet_client/*", why: ROBOTS },
  ],
  accounts: async () => [],
});
