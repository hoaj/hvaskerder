// What is on in Eventbrite's search for a city. This CLI sends Eventbrite nothing itself: the events come from the
// binary of https://github.com/hoaj/eventbrite-plugin (lib/eventbrite.ts).
import { defineSite, type Auth } from "./runtime/site";

const WHY = "This skill sends Eventbrite nothing itself: the eventbrite program of hoaj/eventbrite-plugin reads it";

export default defineSite({
  plugin: "hvaskerder",
  skill: "eventbrite",
  repo: "hoaj/hvaskerder",
  version: "0.80.1",
  generatedWith: "0.35.6",
  origin: "https://www.eventbrite.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // The daily check runs Operations, and this skill has none; eventbrite-plugin checks Eventbrite itself.
  dailyCheck: false,
  bootstrap: async () => ({ headers: {} }),
  readOnlyRequests: [],
  // the search, the event pages and the API the program reads
  never: [
    { path: "/d/*", why: WHY },
    { path: "/e/*", why: WHY },
    { path: "/api/*", why: WHY },
  ],
  accounts: async () => [],
});
