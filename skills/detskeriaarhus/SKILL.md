---
name: detskeriaarhus
description: "Use when the user asks what is on in Aarhus on a day, a weekend or in a period from the municipality's own calendar: AarhusGuiden, Det sker i Aarhus, a Folkehus (fællesspisning, banko, fællessang, foredrag, repaircafé, croquis), a library, or a concert, a play or a guided walk its organiser entered there. Reads Aarhus Kommune's event database: each event with start, end, place, price and text. Needs an API key of the user's own (DETSKERIAARHUS_API_KEY). Read only."
---
<!-- version: 0.75.0 -->

# detskeriaarhus

- `bin/detskeriaarhus` (`bin/detskeriaarhus.exe` on Windows) in this skill's folder is a CLI for https://api.detskeriaarhus.dk; below, `detskeriaarhus` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `detskeriaarhus event list` | `[--from <from>]` first date an event starts on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event starts on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title, the place or the text (any case, accents ignored)<br>`[--include-cancelled]` also events that say they are cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | Events in Aarhus on a day or period, soonest first, from Aarhus Kommune's event database «Det sker i Aarhus», which AarhusGuiden and the municipality's Folkehuse show: communal dinners, bingo, song, talks and repair cafés in the Folkehuse, the libraries, concerts, theatre, guided walks, entered by some 500 organisers, each with start, end, place, price and text; not exhibitions, courses, nor what is not open to all. Needs an API key of your own in DETSKERIAARHUS_API_KEY |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## The key

The database answers only a request with an API key, which Aarhus Kommune gives to those who ask: kommunikation@mkb.aarhus.dk. The CLI reads it from the environment variable `DETSKERIAARHUS_API_KEY`. Without one it exits 2 and says so: tell the user where to ask, and use `kultunaut event list --city aarhus` meanwhile. Never take the key that the municipality's own pages send: it is theirs. Never print the user's.

## Reading the rows

Source: **Det sker i Aarhus**, Aarhus Kommune's event database (licence CC BY 4.0). Name it when you present a row, and give the row's `url`, the event's page on AarhusGuiden.

- **Each start is a row.** An event that lasts past midnight is on the day it starts. `time` is null when it is on all day.
- **Organisers write the entries themselves**, so the price is free text: `priceText` has it as written, and `priceMinDKK` and `priceMaxDKK` what could be read from it. All three are null when nothing was written. `free` is true only when the entry says so.
- **Left out:** exhibitions and anything else that lasts more than a day, courses of several times, general meetings, what its organiser has marked as not open to all, and events outside the municipality.
- **Who it is for** is in the text alone: some evenings in the Folkehuse are for men, for women, for seniors or for parents on leave, and a dinner often has a last day to buy a ticket. Read `description` before you suggest one, and say it.
- `tags` are the organiser's own words. `soldOut` and `cancelled` are read from the entry's status and title; cancelled ones are left out unless you pass `--include-cancelled`.
- `complete: false` means something may be missing: `unreadable` counts entries that could not be read, the `--limit` cut the list, or an entry was lost between two pages.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/detskeriaarhus` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2, about `DETSKERIAARHUS_API_KEY` | input | See [The key](#the-key) |
| 2 | input | Fix the flags (see `detskeriaarhus help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `detskeriaarhus login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `detskeriaarhus check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Entering or correcting an event: the organiser does it at https://api.detskeriaarhus.dk.
- An exhibition or a course: they are not rows. Give https://aarhusguiden.dk.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- The database is only read: an organiser enters and corrects events on its own pages, signed in. The CLI never sends `POST /*`; the user does it on the site.
- The database is only read: an organiser enters and corrects events on its own pages, signed in. The CLI never sends `PUT /*`; the user does it on the site.
- The database is only read: an organiser enters and corrects events on its own pages, signed in. The CLI never sends `PATCH /*`; the user does it on the site.
- The database is only read: an organiser enters and corrects events on its own pages, signed in. The CLI never sends `DELETE /*`; the user does it on the site.
- The database's sign-in, registration and admin pages are the organisers' own. The CLI never sends `/admin*`; the user does it on the site.
<!-- never:end -->
