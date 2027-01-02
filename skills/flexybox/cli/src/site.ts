// The site this CLI skill wraps: Flexybox's public API, which the booking pages of the studios that book with Flexybox
// (https://profile.flexybox.com/<studio>/classes-new) read their schedules from. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Booking a session, buying a ticket or a membership, or sending anything to Flexybox is the user's own, in the studio's booking";

export default defineSite({
  plugin: "hvaskerder",
  skill: "flexybox",
  repo: "hoaj/hvaskerder",
  version: "0.80.3",
  generatedWith: "0.35.6",
  origin: "https://flexybox-proxy.azurewebsites.net",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Public JSON (operations/), the studio named in the path; no cookie or token needed.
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
  ],
  accounts: async () => [],
});
