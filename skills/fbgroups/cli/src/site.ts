// Events that clubs and communities announce in their public Facebook groups only. This CLI sends Facebook nothing itself: the posts come from
// the binary of https://github.com/hoaj/facebook-groups-plugin (lib/posts.ts), and a model reads the events out of them (lib/read.ts).
import { defineSite, type Auth } from "./runtime/site";

const WHY = "This skill sends Facebook nothing itself: the facebook-groups program of hoaj/facebook-groups-plugin reads the public groups";

export default defineSite({
  plugin: "hvaskerder",
  skill: "fbgroups",
  repo: "hoaj/hvaskerder",
  version: "0.80.1",
  generatedWith: "0.35.6",
  origin: "https://www.facebook.com",
  graphqlPath: "/api/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // The daily check runs Operations, and this skill has none; facebook-groups-plugin checks Facebook's groups itself.
  dailyCheck: false,
  bootstrap: async () => ({ headers: {} }),
  readOnlyRequests: [],
  never: [
    { path: "/api/graphql/*", why: WHY },
    { path: "/groups/*", why: WHY },
  ],
  accounts: async () => [],
});
