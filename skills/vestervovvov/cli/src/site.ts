// The site this CLI skill wraps: Vester Vov Vov's ticket app (ebillet's white-label app). Public, no sign-in.
import { defineSite, type Auth } from "./runtime/site";

const TICKETS = "Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site";

export default defineSite({
  plugin: "hvaskerder",
  skill: "vestervovvov",
  repo: "hoaj/hvaskerder",
  version: "0.78.1",
  generatedWith: "0.35.6",
  origin: "https://billet.vestervovvov.dk",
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
  // Requests this CLI never sends, whatever a command or --confirm says: every write, and ebillet's ticket, customer
  // and payment services, which the app reaches by GET too.
  never: [
    { method: "POST", path: "/*", why: TICKETS },
    { method: "PUT", path: "/*", why: TICKETS },
    { method: "PATCH", path: "/*", why: TICKETS },
    { method: "DELETE", path: "/*", why: TICKETS },
    { path: "/systemnative/ticketgate.asmx*", why: TICKETS },
    { path: "/systemnative/customer.asmx*", why: TICKETS },
    { path: "/dibs/*", why: TICKETS },
    { path: "/altapay-betaling-multi/*", why: TICKETS },
  ],
  accounts: async () => [],
});
