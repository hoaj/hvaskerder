// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying a ticket or an annual pass, signing up or sending anything to ARoS is the user's own, on the site";
const ADMIN = "The site's Umbraco sign-in and admin are not for this CLI, and its robots.txt asks robots to stay out";

export default defineSite({
  plugin: "hvaskerder",
  skill: "aros",
  repo: "hoaj/hvaskerder",
  version: "0.79.0",
  generatedWith: "0.35.6",
  origin: "https://www.aros.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // The calendar's own JSON and the events' server-rendered pages (operations/); no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  // Says what it is.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. The calendar is read with a POST, so POST is not here.
  never: [
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { path: "/umbraco*", why: ADMIN },
  ],
  accounts: async () => [],
});
