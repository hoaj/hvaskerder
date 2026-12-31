// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying a ticket or wine, or sending anything to Kjær & Sommerfeldt, is the user's own, on the site";
const ROBOTS = "The shop's robots.txt disallows this part of the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "kjaersommerfeldt",
  repo: "hoaj/hvaskerder",
  version: "0.80.1",
  generatedWith: "0.35.6",
  origin: "https://www.kjaersommerfeldt.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // A server-rendered page, read through an HTML Operation (operations/); no cookie or token needed.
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
    { path: "/konto/*", why: ROBOTS },
    { path: "/*sog/*", why: ROBOTS },
  ],
  accounts: async () => [],
});
