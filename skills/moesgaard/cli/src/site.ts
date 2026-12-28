// The site this CLI skill wraps. Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Buying a ticket or an annual pass, signing up or sending anything to Moesgaard Museum is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "moesgaard",
  repo: "hoaj/hvaskerder",
  version: "0.76.0",
  generatedWith: "0.35.6",
  origin: "https://moesgaardmuseum.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. Off:
  // robots.txt asks robots to come between 00 and 04 UTC (Visit-time), and that check runs at 5 and 17. The website's
  // collector, which keeps to those hours, files Drift itself.
  dailyCheck: false,
  // The feed behind the calendar page; no cookie or token needed. robots.txt also asks for 5 seconds between requests.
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
  ],
  accounts: async () => [],
});
