// What Meetup's groups hold in a city. This CLI sends Meetup nothing itself: the events come from the binary of
// https://github.com/hoaj/meetup-plugin (lib/meetup.ts).
import { defineSite, type Auth } from "./runtime/site";

const WHY = "This skill sends Meetup nothing itself: the meetup program of hoaj/meetup-plugin reads it";

export default defineSite({
  plugin: "hvaskerder",
  skill: "meetup",
  repo: "hoaj/hvaskerder",
  version: "0.79.0",
  generatedWith: "0.35.6",
  origin: "https://www.meetup.com",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // The daily check runs Operations, and this skill has none; meetup-plugin checks Meetup itself.
  dailyCheck: false,
  bootstrap: async () => ({ headers: {} }),
  readOnlyRequests: [],
  // the GraphQL API and the pages the program reads
  never: [
    { path: "/gql2", why: WHY },
    { path: "/*/events/*", why: WHY },
    { path: "/find/*", why: WHY },
  ],
  accounts: async () => [],
});
