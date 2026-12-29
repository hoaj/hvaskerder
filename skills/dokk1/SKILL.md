---
name: dokk1
description: "Use when the user asks what is on at Dokk1, Aarhus's main library and culture house on the harbour (Hack Kampmanns Plads 2), on a day, a week or in a period, or for talks, concerts, films, children's readings, workshops, book, game and knitting clubs or help with phones and computers in Aarhus: each with day, start, end, price, ticket link and whether it is cancelled. Reads dokk1.dk's own calendar. Read only."
---
<!-- version: 0.77.0 -->

# dokk1

- `bin/dokk1` (`bin/dokk1.exe` on Windows) in this skill's folder is a CLI for https://dokk1.dk; below, `dokk1` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `dokk1 event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also what the calendar marks as cancelled<br>`[--limit <n>]` most rows to return (default 40) | What is on at Dokk1, Aarhus's main library and culture house on the harbour, on a day or period, soonest first, from its own calendar: talks, concerts, films, readings for children, workshops, book and game clubs and help with phones and computers, each with start, end, price and ticket link; its exhibitions and what is for daycares and school classes are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Dokk1** (https://dokk1.dk/det-sker). Name it when you present a row, and give the row's `url`. One run is one request for each page of the calendar's list (20 dates a page) and one for each event's own page, about a second apart.

- **What there is:** what Aarhus Bibliotekerne and the house's partners hold at Dokk1: talks and debates, concerts and readings for children, Søndagsfilm, workshops, book clubs, chess, mahjong and knitting, and AppsCafé and other help with phones, computers and forms. Most is free and needs no sign-up; a few things cost something and have a `ticketUrl`.
- `date`, `time` and `endTime` are Copenhagen time. An event held on several dates (AppsCafé twice a week) is one row per date, each with its own hours.
- `priceDKK`, `priceText`, `ticketUrl` and `description` come from the event's own page. `free` is true for "Gratis" with no amount; `priceDKK` is the lowest amount the page gives ("Gratis for børn, voksne 50,-" is 50). A page that cannot be read leaves them null and keeps the list's short text: null is an unknown price, not a free one.
- `categories` are the calendar's own: Børn, Litteratur, Kreativitet, Lyd og musik, Film, Viden og demokrati, Spil og teknologi, Hjælp og vejledning, Bæredygtighed og natur.
- **Left out:** the exhibitions (open all day for weeks, in the house's hours), and what is for daycares (Dagtilbud) and school classes (Skole).
- `cancelled: true` (only with `--include-cancelled`) is an event the calendar marks "Aflyst:"; the title has the word taken off. `soldOut: true` is one marked "UDSOLGT -", or sold out on its own page; the title loses that word too.
- `complete: false` means something may be missing: the period takes in today, the site showed its default list because nothing matched the period, `unreadable` counts dates whose day or hours could not be read, the list ran past 40 pages, or the `--limit` cut it.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/dokk1` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `dokk1 help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `dokk1 login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `dokk1 check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Other libraries, culture houses and events in Aarhus: `kultunaut event list --city aarhus`.
- Booking a room, a ticket or borgerservice: the user does it on https://dokk1.dk.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking a room or a ticket, signing up or writing to Dokk1 is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Booking a room or a ticket, signing up or writing to Dokk1 is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Booking a room or a ticket, signing up or writing to Dokk1 is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking a room or a ticket, signing up or writing to Dokk1 is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- robots.txt closes the site's search. The CLI never sends `/search*`; the user does it on the site.
- The site's Drupal admin is not for this CLI. The CLI never sends `/admin*`; the user does it on the site.
- The site's Drupal sign-in is not for this CLI. The CLI never sends `/user*`; the user does it on the site.
<!-- never:end -->
