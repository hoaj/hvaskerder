// What is on on Luma in a city. This CLI sends Luma nothing itself: the events come from the binary of
// https://github.com/hoaj/luma-plugin (lib/luma.ts).
import { defineSite, type Auth } from "./runtime/site";

const WHY = "This skill sends Luma nothing itself: the luma program of hoaj/luma-plugin reads it, and registering is the user's own, on luma.com";

export default defineSite({
  plugin: "hvaskerder",
  skill: "luma",
  repo: "hoaj/hvaskerder",
  version: "0.80.0",
  generatedWith: "0.35.6",
  origin: "https://api.luma.com",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // The daily check runs Operations, and this skill has none; luma-plugin checks Luma itself.
  dailyCheck: false,
  bootstrap: async () => ({ headers: {} }),
  readOnlyRequests: [],
  // the lists, event pages and calendars the program reads
  never: [
    { path: "/discover/*", why: WHY },
    { path: "/event/*", why: WHY },
    { path: "/calendar/*", why: WHY },
    { path: "/url", why: WHY },
  ],
  accounts: async () => [],
});
