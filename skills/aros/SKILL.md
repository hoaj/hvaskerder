---
name: aros
description: "Use when the user asks what is on at ARoS, the art museum in Aarhus (Aros Allé 2), on a day, a weekend or in a period: a guided tour (rundvisning, omvisning) on a Sunday, an evening, for children (Børnetime) or on parental leave (Kunst på barsel), yoga, mindfulness or music in James Turrell's dome As Seen Below, a talk, a workshop, slow looking, an opening (ARoS After Hours), or the open workshop for children in the school holidays (Ferie i farver). Reads the museum's own calendar on aros.dk: each showing with start, end, room, price, sold out and text. Read only."
---
<!-- version: 0.75.0 -->

# aros

- `bin/aros` (`bin/aros.exe` on Windows) in this skill's folder is a CLI for https://www.aros.dk; below, `aros` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `aros event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events whose title says they are cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | What is on at the art museum ARoS (Aros Allé 2, Aarhus C) on a day or period, soonest first: guided tours (Sunday, evening, for children, for parents on leave), yoga, mindfulness and music in James Turrell's dome As Seen Below, talks, workshops, openings and the open workshop for children in the school holidays, each showing with start, end, room, price and text; not the exhibitions, nor what is only for those with an annual pass |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **ARoS** (https://www.aros.dk/kalender/). Name it when you present a row, and give the row's `url`. One run is one request for the calendar and one page for each different title in the period, a second apart: ask for the period you need, not for months.

- **Each showing is a row**, with the museum's own words for its kind in `categories` (`Rundvisning`, `Kunst og krop`, `Børn og familier`, `Workshop` …) and the place in the museum in `room` (`Niv. 4`, `As Seen Below`, the dome beside it).
- **Prices:** `priceDKK` is the price without the museum's annual pass (årskort), and `priceText` is all the museum says of it. «Ex. entré til museet» means that the museum's own ticket comes on top: always say so. «Gratis med årskort eller efter betalt entré» is free only once that ticket is paid: `free` is null, never say it is free. `free` is true only for a «gratis» with no such condition. All three are null when the page gives no price.
- **The open workshop in the school holidays** (Ferie i farver, Leg med farver) is a row a day: people come and go between `time` and `endTime`.
- `ageFrom` is the lowest age the text gives, often a recommendation.
- `soldOut` is true when the calendar says so; the word is left out of `title`.
- `ticketUrl` is the museum's shop. It is null when the event has no ticket, and on the later days of an event that is on more than once: the link is then on the row's own `url`.
- **Left out:** what is only for those with the annual pass, since a membership is no ticket. The **exhibitions** are not rows: give https://www.aros.dk/udstillinger/ for those.
- **Cancelled and postponed events** (by the title) are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- `complete: false` means something may be missing: `unreadable` counts events in the period that could not be read (say so instead of "no more"), the `--limit` cut the list, or the period has more different events than one run reads (about 60).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/aros` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `aros help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `aros login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `aros check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket or an annual pass, or signing up: never. Give the user the `ticketUrl` or the `url`.
- The museum's exhibitions, opening hours, café or shop: the CLI reads only the calendar.
- Anything else in Aarhus: use `kultunaut event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket or an annual pass, signing up or sending anything to ARoS is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket or an annual pass, signing up or sending anything to ARoS is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket or an annual pass, signing up or sending anything to ARoS is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- The site's Umbraco sign-in and admin are not for this CLI, and its robots.txt asks robots to stay out. The CLI never sends `/umbraco*`; the user does it on the site.
<!-- never:end -->
