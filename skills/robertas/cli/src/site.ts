// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site";
const ADMIN = "The site's WordPress sign-in and admin are not for this CLI";

export default defineSite({
  plugin: "hvaskerder",
  skill: "robertas",
  repo: "hoaj/hvaskerder",
  version: "0.79.1",
  generatedWith: "0.35.6",
  origin: "https://robertassociety.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // A WordPress site: the calendar page asks its theme's admin-ajax action for a period's events (a read sent as POST), and
  // WordPress's own REST list has their texts. No cookie or token needed; robots.txt allows both.
  bootstrap: async () => ({ headers: {} }),
  // Says what it is.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. The calendar is a POST to admin-ajax, which only
  // reads; the site's other admin-ajax actions differ from it only in a body field, so that path has no entry.
  never: [
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { method: "POST", path: "/wp-json/*", why: WRITES },
    { method: "POST", path: "/wp-comments-post.php*", why: WRITES },
    { path: "/wp-admin/admin-post.php*", why: WRITES },
    { path: "/wp-admin/post.php*", why: ADMIN },
    { path: "/wp-login.php*", why: ADMIN },
    { path: "/xmlrpc.php*", why: ADMIN },
  ],
  accounts: async () => [],
});
