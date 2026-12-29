// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Signing up, paying or sending anything to DanseParaplyen or a dance society is the user's own, on the site";
const ADMIN = "The site's WordPress sign-in and admin are not for this CLI";

export default defineSite({
  plugin: "hvaskerder",
  skill: "danseparaplyen",
  repo: "hoaj/hvaskerder",
  version: "0.79.0",
  generatedWith: "0.35.6",
  origin: "https://danseparaplyen.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // A WordPress site whose calendar (the plugin EventON) loads its events with a POST that carries a token from the
  // calendar page (operations/). The token is read with each run, since an old one is refused; no cookie is needed.
  bootstrap: async () => ({ headers: {} }),
  // Says what it is.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. The calendar's own read is a POST to the front
  // page, and the plugin's other actions differ from it only in the query, so that path has no entry.
  never: [
    { method: "POST", path: "/wp-*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { path: "/wp-admin*", why: ADMIN },
    { path: "/wp-login.php*", why: ADMIN },
    { path: "/xmlrpc.php*", why: ADMIN },
  ],
  accounts: async () => [],
});
