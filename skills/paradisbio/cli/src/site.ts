// The site this CLI skill wraps. Public, no sign-in.
// Øst for Paradis in Aarhus. Park Bio in Copenhagen has the same ticket system on its own website, which
// operations/listProgramme.ts reads there (its `host`). Neither site has a robots.txt (404); Park Bio's terms (/terms_and_conditions) are on buying tickets.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying tickets, signing up or sending anything to Øst for Paradis or Park Bio is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "paradisbio",
  repo: "hoaj/hvaskerder",
  version: "0.75.0",
  generatedWith: "0.35.6",
  origin: "https://www.paradisbio.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Server-rendered pages, read through HTML Operations (operations/); no cookie or token needed.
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
    // where the ticket links go: it begins an order
    { path: "/order_movie_ticket*", why: WRITES },
  ],
  accounts: async () => [],
});
