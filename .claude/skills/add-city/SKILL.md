---
name: add-city
description: Use when adding a city to hvaskerder, so it gets its own map at https://<city>.hvaskerder.dk. Goes from the count of events to the city's folder, its sources, the launch and the search engines. Not for one more source of a city the website has (add-site), nor for what such a city's map lacks (find-missing-events).
---

# Add a city

The page, its design and the collector are every city's already ([Cities](../../../server/README.md#cities)). A city is an entry in `skills/cities.ts`, a folder `server/cities/<city>/` and, most of the work, its sources. `<city>` is the word in its address, in a–z.

Svendborg is the worked example of a small city, live in a day: [the city](https://github.com/hoaj/hvaskerder/pull/475), then its own sources ([#476](https://github.com/hoaj/hvaskerder/pull/476), [#484](https://github.com/hoaj/hvaskerder/pull/484), [#486](https://github.com/hoaj/hvaskerder/pull/486), [#489](https://github.com/hoaj/hvaskerder/pull/489)) and [the look for missing events](https://github.com/hoaj/hvaskerder/pull/497). Aarhus is that of a large one: [the city with the CLIs the repo had](https://github.com/hoaj/hvaskerder/pull/515), then ten new sources in one pull request ([#516](https://github.com/hoaj/hvaskerder/pull/516)).

## 1. The domain

There is nothing to do: Railway's service has the wildcard domain `*.hvaskerder.dk`, and Cloudflare a proxied `*` record to it, so every `<city>.hvaskerder.dk` answers at once, with Copenhagen's page until the city is in `cities/index.ts`. `kbh` alone has a domain of its own. (Railway's Hobby plan allows two for a service: these are both.)

Done when `curl -s -o /dev/null -w '%{http_code}' https://<city>.hvaskerder.dk/healthz` says 200.

## 2. Enough events

On a branch, installed as CI does (`bun install` in `.`, `server` and every `skills/*/cli`), add the city to `skills/cities.ts`. Some CLIs then lack what their website calls it, and each one's own typecheck says so:

```sh
for s in $(git grep -l 'cities"' -- 'skills/*/cli/src/*' | cut -d/ -f1-3 | sort -u); do (cd $s && bunx tsc --noEmit -p . | sed "s|^|$s |"); done
```

Fill those in, KultuNaut first: its name for the city is an option of `Area` on its search page (`Svendborg-storkommune`). Now ask it, the broadest calendar, a day at a time, for a weekday, a Friday and a Saturday:

```sh
bun skills/kultunaut/cli/src/main.ts event list --city <city> --all --from <YYYY-MM-DD> | jq '.events | length'
```

Rows are more than events, since training, scouts' meetings and cinema are left out later: Svendborg had 10 to 58 rows a day, and 39 events on the map in the 14 days it went live with. Ask for Svendborg's same three days, and tell the user the numbers side by side.

Done when the user has seen the number and wants the city.

## 3. The folder

In `server/cities/<city>/`, in this order, since each needs the one before:

1. `index.ts` and `sources.ts` as Svendborg's, with `kultunaut` alone for now, `places.json`, `facebook-pages.json` and `facebook-events.json` empty (`[]`), and the city's line in `cities/index.ts` and in `src/collect/sources/index.ts` (else a source only this city has is no source). `words` and `zooms` are the city's own: 10.1 on a computer and 9.5 on a phone suit Svendborg's 0.28° from south to north, one less a city twice as high.
2. `bun server/scripts/make-boundary.ts <city>`: its areas, the municipality as one. A city whose districts the map should draw (and the agent tool `search_events` filter by) is made as Copenhagen's ([the map data](../../../server/README.md#the-map-data)).
3. `map.json` with only its `box` (`City.map` in `cities/city.ts` says how wide), then `bun server/scripts/make-map.ts <city> <build>` (its first lines say where a build is found and what it needs), and upload the archive with the command it prints. The image is built from that release, so it must be there before the merge.
4. `bun server/scripts/get-map.ts`, then `make-border.ts <city>`, `make-pictures.ts <city>` and `make-icons.ts`.

The typecheck in `server/` is red until 3 has filled `map.json`.

Done when `bun run typecheck` and `bun test tests/cities.test.ts tests/seo.test.ts` pass in `server/`, and you have seen the city's page with events, on a computer and a phone, light and dark:

```sh
bun server/scripts/try-city.ts <city> <a folder outside the repo>
```

## 4. Reuse the CLIs the repo has

Most of a city's events come through CLIs that are here already, so go through all of them before any new one:

1. **Those that take `--city`:** `git grep -E '^ +city: z.enum' -- 'skills/*/cli/src/commands/*'`. One with `citiesOf(<TABLE>)` refuses a city its table lacks, which says nothing of its website: look there (Salsavida has a guide to Odense), and add the city to the table when it is covered. Then ask each for the city, this month and next. One that has events there goes into `sources.ts`, in the order of who leads.
2. **Those that do not, but whose website covers the city too:** a chain, a ticket shop, a national league or calendar, or one with a sister in the city (migogkbh.dk has migogodense.dk, with the same calendar behind it). Go through every other CLI's website (`grep origin: skills/*/cli/src/site.ts`) and look on those that may; the descriptions tell only of the city they were made for. One that has the city gets `--city` ([Cities](../../../server/README.md#cities)), as [#474](https://github.com/hoaj/hvaskerder/pull/474) did for six, and goes into `sources.ts`.
3. **Platforms the city's venues use** (YOGO, Flexybox, BookSpot, Luma, Understory, Facebook, Instagram): the venue is a line in that CLI's or the city's list, by the table in [add-site](../add-site/SKILL.md)'s step 1. A Facebook page or an Instagram account only after its CLI has read it signed out. Take the Facebook pages that give most, some 20 for a large city: each is read 45 times a month, about 0.3 MB a time, mostly through a proxy whose gigabytes [boligher](https://github.com/hoaj/boligher) shares.

Run `try-city.ts` again and read the whole list of the 14 days, by day (the command in [add-site](../add-site/SKILL.md)'s step 2 without its `grep`, at the local address, with the place's `address` too):

- **Every event has a pin.** `bun server/scripts/no-pin.ts <folder> <city>` lists those without.
- **Every pin is on the right house.** Villages of one municipality share street names («Lundevej 2» is three places in Svendborg), so look at each address without a postcode. A wrong or missing one gets its point in `places.json`.
- **No event is there twice.** Sources name one house differently (Borgerforeningen, «Borgerforeningen Svendborg Teater»). A double that `events/merge.ts` should have joined is a rule for every city, with a test, not an exception for this one.

Done when you can say of every CLI in `skills/` that it is in the city's `sources.ts`, has nothing there, or is another city's own website, and the three hold for all 14 days. Then write the command table of each CLI you gave the city anew, with the generator's `regen.ts`.

## 5. Launch

A city goes live with these sources. Its own come after, each in its own pull request.

1. **Where the cities are named by hand:** go through each line of `git grep -in svendborg -- '*.md' '*.yml' | grep -v '^skills/'` and of the guide, `skills/hvaskerder/SKILL.md`. The ones that are missed without a sound are `URLS` and `CITIES` in `.github/workflows/drift-check.yml`, the watch on the website.
2. **The pull request**, reviewed, and merged once CI is green. A test that counts on the cities there are is corrected to hold for any number.
3. **The visits:** the city's series on hoaj.io, by the "Visits page" section of [its README](https://github.com/hoaj/hoaj.io#readme).
4. **The search engines**, in the user's Chrome. Google's Search Console and Bing's Webmaster Tools both have `hvaskerder.dk` as one site for every city: no new site and no DNS record. Submit `https://<city>.hvaskerder.dk/sitemap.xml` in both, and at Bing also the sitemap's addresses without `/begivenhed/` under «URL Submission». Bing signs the user out between times: they sign in themselves. In a hidden tab typed text is lost, so set the field's value from the page and dispatch `input`.

A website's day ends at 05:00, so a city launched after midnight has an empty evening until then.

Done when `https://<city>.hvaskerder.dk` shows the city's events, Copenhagen's 14 days are as many as before, and both search engines say «Success» for the sitemap.

## 6. The city's own sources

Look for what the map lacks, widely, before you build: the town's event calendar, venues, breweries, museums, sports clubs, folkeuniversitet, evening schools. In Svendborg three subagents did it at once: nationwide platforms, the town's own places and societies, its Facebook and Instagram pages. For each candidate they gave the events of the 14 days that the map did not have, and what its terms and robots.txt say.

Expect little beyond KultuNaut from each: in Svendborg it had the library, the theatre, the concert hall, the tourist office and the churches already. In Aarhus, of 380 events in the 14 days, KultuNaut had 152, the other CLIs the repo had 98, Facebook pages 74, and ten new sources 87: the museums, a cinema, saunas, bars with something every week, the dance societies and the folkeuniversitet. Build the ones that add most, with [add-site](../add-site/SKILL.md), whose first step looks once more for a CLI that fits: a new one is the last resort. Several can be built at once by a subagent each, in a worktree of its own, when each keeps to its skill, its source and its test, and one hand then joins what they share: the cities' `sources.ts` and `places.json`, and the guide. Only events anyone can join count, free or paid per time.

Then run [find-missing-events](../find-missing-events/SKILL.md) for the city.

Done when every candidate is a source, or stands with the reason it is not: in the header of the city's `sources.ts`, or in the run's note in find-missing-events.

## 7. The day after

The days after tomorrow are read at 03:00, so look again once the city has had a night:

- `curl -s -H "x-hoaj-key: $HOAJ_SITE_KEY" https://<city>.hvaskerder.dk/api/days/<day> | jq '[.collectedAt[] | select(.ok | not) | .source]'` for each day. Today may lack some, since sources drop what has begun. A later day may not: the page then tells visitors that its events are old.
- The open issues whose title names the city.
- Step 4's three checks, now on the live address.

Then correct this skill where the city went another way than it says.

Done when all of it is in order, or has an issue, and the user has the numbers: events in the 14 days, by source.
