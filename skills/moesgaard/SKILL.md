---
name: moesgaard
description: "Use when the user asks what is on in Aarhus at Moesgaard Museum (Moesgård Allé 15, Højbjerg), the museum of archaeology and ethnography south of the city, on a day, a weekend or in a period: a guided tour of an exhibition (guidet tur, omvisning), an evening talk (foredrag), a concert, a workshop or a Saturday brunch with a talk. Reads the museum's own calendar on moesgaardmuseum.dk: each showing with start, end, price, text and ticket link, months ahead. Aarhus only. Read only."
---
<!-- version: 0.80.0 -->

# moesgaard

- `bin/moesgaard` (`bin/moesgaard.exe` on Windows) in this skill's folder is a CLI for https://moesgaardmuseum.dk; below, `moesgaard` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `moesgaard event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events that say they are cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | What is on at Moesgaard Museum (Moesgård Allé 15, Højbjerg, south of Aarhus) on a day or period, soonest first: guided tours of the exhibitions, evening talks, concerts, workshops and Saturday brunches with a talk, each showing with start, end, price, text and ticket link; not the exhibitions themselves |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Moesgaard Museum** (https://moesgaardmuseum.dk). Name it when you present a row, and give the row's `url`. One run is one request, whatever the period (one more, 5 seconds later, for each 100 showings before its end), so ask for all the days at once. The site's robots.txt asks robots to come between 00 and 04 UTC: run it for a user's own question, never on a schedule outside those hours.

- **Each showing is a row.** A guided tour starts up to three times a day: tell it as one event with its starts. `eventId` is the same for every showing of one event.
- **`title`** is the museum's own, but a tour that is called by its exhibition alone (`Maya`) has `Guidet tur: ` before it, as the calendar page shows.
- **`type`** is the museum's: `guided_tour`, `lecture`, `workshop`, `saturday_buffet` (brunch with a talk), or a wider one, such as `lectures_and_conversations` for a concert.
- **Prices:** `priceDKK` is the adults' price and `priceText` all of them, without the members' (in `description`). `entré ikke inkluderet` means that the museum's entrance ticket comes on top: say so. `free` is true only for what the museum calls free.
- **`ageFrom`** is the age limit, when the text gives one.
- **Sold out:** the calendar does not say. `soldOut` is null unless the title does: point to `ticketUrl`, the museum's ticket shop.
- **Cancelled and postponed events** (by the title) are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- **Left out:** the journeys abroad that the museum sells with a travel agency. The **exhibitions** are not in the calendar: give https://moesgaardmuseum.dk/udstillinger for those.
- `complete: false` means something may be missing: `unreadable` counts events in the period that could not be read, the `--limit` cut the list, the calendar gave nothing at all, or the period takes in a past date, or today after 6 in the morning (the calendar may drop what has begun).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/moesgaard` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `moesgaard help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `moesgaard login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `moesgaard check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket or an annual pass (årskort), or signing up: never. Give the user the row's `ticketUrl` or `url`, where they do it themselves.
- The museum's exhibitions, opening hours, entrance prices and café: the CLI reads only the calendar.
- Anything else in Aarhus: use `kultunaut event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket or an annual pass, signing up or sending anything to Moesgaard Museum is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying a ticket or an annual pass, signing up or sending anything to Moesgaard Museum is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket or an annual pass, signing up or sending anything to Moesgaard Museum is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket or an annual pass, signing up or sending anything to Moesgaard Museum is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
