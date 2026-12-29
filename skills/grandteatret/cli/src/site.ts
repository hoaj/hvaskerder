// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site";
const ADMIN = "The site's WordPress sign-in and admin are not for this CLI";

export default defineSite({
  plugin: "hvaskerder",
  skill: "grandteatret",
  repo: "hoaj/hvaskerder",
  version: "0.79.0",
  generatedWith: "0.35.6",
  origin: "https://grandteatret.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  bootstrap: async () => ({ headers: {} }),
  // Every request says what it is, as the plugin's other WordPress venues do.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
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
