// The site this CLI skill wraps: BookSpot's guest API, which the booking widget (https://app.bookspot.io/widget/v3) of
// the shops that book with BookSpot reads their sessions from. Public, no sign-in: the API wants the shop's guest key,
// which the widget gets with its own settings (operations/getWidget.ts), and so does this CLI.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Booking a session, buying a voucher, joining a waiting list, or changing anything at BookSpot is the user's own, in the shop's booking";

export default defineSite({
  plugin: "hvaskerder",
  skill: "bookspot",
  repo: "hoaj/hvaskerder",
  version: "0.80.3",
  generatedWith: "0.35.6",
  origin: "https://api.bookspot.io",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Public JSON (operations/); no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  // Say what this client is, as yogo and the other sources do.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through. The calendar is read with
  // POST, by Operations of its own.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says.
  never: [
    { method: "POST", path: "/api/*orders*", why: WRITES },
    { method: "POST", path: "/api/*waitlist*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
  ],
  accounts: async () => [],
});
