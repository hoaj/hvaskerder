// The site this CLI skill wraps: DFI's data service, which Cinemateket's pages on www.dfi.dk read the programme from.
// Public, no sign-in. www.dfi.dk's robots.txt shuts out Claude's agents by name; the maintainer has allowed this skill.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying tickets, becoming a member or sending anything to Cinemateket is the user's own, on dfi.dk";

export default defineSite({
  plugin: "hvaskerder",
  skill: "cinemateket",
  repo: "hoaj/hvaskerder",
  version: "0.78.1",
  generatedWith: "0.35.6",
  origin: "https://data.dfi.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // One public JSON programme (operations/); no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  // A client that says what it is, as every source of hvaskerder does.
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
