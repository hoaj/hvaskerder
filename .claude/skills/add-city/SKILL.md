---
name: add-city
description: Use when adding a city to hvaskerder, so it gets its own map at https://<city>.hvaskerder.dk. Goes from the domain and the count of events to the city's folder, its sources, the launch and the search engines. Not for one more source of a city the website has (add-site), nor for what such a city's map lacks (find-missing-events).
---

# Add a city

The page, its design and the collector are every city's already ([Cities](../../../server/README.md#cities)). A city is an entry in `skills/cities.ts`, a folder `server/cities/<city>/` and, most of the work, its sources. `<city>` is the word in its address, in a–z.

Svendborg is the worked example, live in a day: [the city](https://github.com/hoaj/hvaskerder/pull/475), then its own sources ([#476](https://github.com/hoaj/hvaskerder/pull/476), [#484](https://github.com/hoaj/hvaskerder/pull/484), [#486](https://github.com/hoaj/hvaskerder/pull/486), [#489](https://github.com/hoaj/hvaskerder/pull/489)) and [the look for missing events](https://github.com/hoaj/hvaskerder/pull/497).

## 1. A place for the domain

`railway domain list --service hvaskerder` shows how many custom domains the service has. Railway's Hobby plan allows two, and `kbh` and `svendborg` take both. For a third the user chooses, before anything is built:

- **One wildcard domain**, `*.hvaskerder.dk`, for every city to come. It needs one of the two places, so a city's page is away while Railway verifies it, and its `_acme-challenge` record must not be proxied at Cloudflare. Not tried here yet: read [Railway's guide](https://docs.railway.com/networking/domains/working-with-domains) first.
- **The Pro plan**, 20 domains for a service.

Done when the city's domain has a place, or the user has chosen how it gets one.

## 2. Enough events

On a branch, add the city to `skills/cities.ts`. `bun run typecheck` in `server/` then names each CLI that must say what its website calls the city; fill those in. Now ask the broadest calendar, a day at a time, for a weekday, a Friday and a Saturday:

```sh
bun skills/kultunaut/cli/src/main.ts event list --city <city> --all --from <YYYY-MM-DD> | jq '.events | length'
```

Rows are more than events, since training, scouts' meetings and cinema are left out later: Svendborg had 10 to 58 rows a day over Christmas, and 39 events on the map in the 14 days it went live with. Ask for Svendborg's same three days, and tell the user the numbers side by side.

Done when the user has seen the number and wants the city.

## 3. The folder

In `server/cities/<city>/`, in this order, since each needs the one before:

1. `index.ts` and `sources.ts` as Svendborg's, with `kultunaut` alone for now, `places.json` and `facebook-pages.json` empty (`[]`), and the city's line in `cities/index.ts`.
2. `bun server/scripts/make-boundary.ts <city>`: its areas, the municipality as one. A city whose districts the page should filter by is made as Copenhagen's ([the map data](../../../server/README.md#the-map-data)).
3. `map.json` with only its `box` (`City.map` in `cities/city.ts` says how wide), then `bun server/scripts/make-map.ts <city> <build>`, and upload the archive with the command it prints. The image is built from that release, so it must be there before the merge.
4. `bun server/scripts/get-map.ts`, then `make-pictures.ts <city>` and `make-icons.ts`.

Done when `bun run typecheck` and `bun test tests/cities.test.ts` pass in `server/`, and you have seen the city's page with events, on a computer and a phone, light and dark:

```sh
bun server/scripts/try-city.ts <city> <a folder outside the repo>
```

## 4. Reuse the CLIs the repo has

Most of a city's events come through CLIs that are here already, so go through all of them before any new one:

1. **Those that take `--city`:** `git grep -l CITY_HELP -- 'skills/*/cli/src/commands/*'`. Ask each for the city, this month and next. One that has events there goes into `sources.ts`, in the order of who leads.
2. **Those that do not, but whose website covers the city too:** a chain, a ticket shop, a national league or calendar. Read every other skill's description (`grep -h '^description' skills/*/SKILL.md`) and look on the websites that may. One that has the city gets `--city` ([Cities](../../../server/README.md#cities)), as [#474](https://github.com/hoaj/hvaskerder/pull/474) did for six, and goes into `sources.ts`.
3. **Platforms the city's venues use** (YOGO, Luma, Understory, Facebook, Instagram): the venue is a line in that CLI's or the city's list, by the table in [add-site](../add-site/SKILL.md)'s step 1. A Facebook page or an Instagram account only after its CLI has read it signed out.

Run `try-city.ts` again and read the whole list of the 14 days, by day (the command in [add-site](../add-site/SKILL.md)'s step 2 without its `grep`, at the local address, with the place's `address` too):

- **Every event has a pin.** `bun server/scripts/no-pin.ts <folder> <city>` lists those without.
- **Every pin is on the right house.** Villages of one municipality share street names («Lundevej 2» is three places in Svendborg), so look at each address without a postcode. A wrong or missing one gets its point in `places.json`.
- **No event is there twice.** Sources name one house differently (Borgerforeningen, «Borgerforeningen Svendborg Teater»). A double that `events/merge.ts` should have joined is a rule for every city, with a test, not an exception for this one.

Done when you can say of every CLI in `skills/` that it is in the city's `sources.ts`, has nothing there, or is another city's own website, and the three hold for all 14 days.

## 5. Launch

A city goes live with these sources. Its own come after, each in its own pull request.

1. **The domain**, which can go first: until the merge it answers with Copenhagen's page. `railway domain <city>.hvaskerder.dk --service hvaskerder` prints a CNAME and a TXT record. Create both with `cf dns records create -z hvaskerder.dk`, as Svendborg's are: the CNAME proxied, the TXT at `_railway-verify.<city>`. A computer that asked for the name too early remembers that it was missing: ask `dig @1.1.1.1 <city>.hvaskerder.dk`.
2. **Where the cities are named by hand:** `git grep -il svendborg -- '*.md' '*.yml'`. Go through every line outside `skills/<a source>/`: the watch on the website (`URLS` in `drift-check.yml`), the README, the glossary, the guide `skills/hvaskerder/SKILL.md`, the crash guide.
3. **The pull request**, reviewed, and merged once CI is green. A test may take every source for Copenhagen's: correct the test.
4. **The visits:** the city's series on hoaj.io, by the "Visits page" section of [its README](https://github.com/hoaj/hoaj.io#readme).
5. **The search engines**, in the user's Chrome. Google's Search Console and Bing's Webmaster Tools both have `hvaskerder.dk` as one site for every city: no new site and no DNS record. Submit `https://<city>.hvaskerder.dk/sitemap.xml` in both, and at Bing also the sitemap's addresses without `/begivenhed/` under «URL Submission». Bing signs the user out between times: they sign in themselves. In a hidden tab typed text is lost, so set the field's value from the page and dispatch `input`.

Done when `https://<city>.hvaskerder.dk` shows the city's events, Copenhagen's 14 days are as many as before, and both search engines say «Success» for the sitemap.

## 6. The city's own sources

Look for what the map lacks, widely, before you build: the town's event calendar, venues, breweries, museums, sports clubs, folkeuniversitet, evening schools. In Svendborg three subagents did it at once: nationwide platforms, the town's own places and societies, its Facebook and Instagram pages. For each candidate they gave the events of the 14 days that the map did not have, and what its terms and robots.txt say.

Expect little beyond KultuNaut from each: in Svendborg it had the library, the theatre, the concert hall, the tourist office and the churches already. Build the ones that add most, with [add-site](../add-site/SKILL.md), whose first step looks once more for a CLI that fits: a new one is the last resort. Only events anyone can join count, free or paid per time.

Then run [find-missing-events](../find-missing-events/SKILL.md) for the city.

Done when every candidate is a source, or stands with the reason it is not: in the header of the city's `sources.ts`, or in the run's note in find-missing-events.

## 7. The day after

The days after tomorrow are read at 03:00, so look again once the city has had a night:

- `curl -s https://<city>.hvaskerder.dk/api/days/<day> | jq '[.collectedAt[] | select(.ok | not) | .source]'` for each day. Today is never whole, since sources drop what has begun. A later day must be: the page tells visitors that its events are old otherwise.
- The open issues whose title names the city.
- Step 4's three checks, now on the live address.

Then correct this skill where the city went another way than it says.

Done when all of it is in order, or has an issue, and the user has the numbers: events in the 14 days, by source.
