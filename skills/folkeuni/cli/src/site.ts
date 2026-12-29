// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "folkeuni",
  repo: "hoaj/hvaskerder",
  version: "0.76.1",
  generatedWith: "0.35.6",
  origin: "https://fuau.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // Public JSON (operations/), which the programme's own page reads; no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  // Say what this client is, as yogo and the other sources do.
  headers: { "user-agent": "hvaskerder (+https://github.com/hoaj/hvaskerder)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. The programme's search is a POST that only reads
  // (/api/shop/products), so the writes are named one by one. robots.txt closes the last one.
  never: [
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { method: "POST", path: "/api/cart*", why: WRITES },
    { method: "POST", path: "/api/orders*", why: WRITES },
    { method: "POST", path: "/api/customer*", why: WRITES },
    { method: "POST", path: "/api/contract*", why: WRITES },
    { method: "POST", path: "/api/donations*", why: WRITES },
    { method: "POST", path: "/api/mailchimp*", why: WRITES },
    { method: "POST", path: "/api/questionnaires*", why: WRITES },
    { path: "/umbraco*", why: "The site's back end is not for this CLI" },
  ],
  accounts: async () => [],
});
