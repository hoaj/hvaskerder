---
name: robertas
description: "Use when the user asks what is on in Aarhus at Roberta's Society (Robertas, Møllegade 3A, Roberta's Stage) on a day, a week or in a period: the free weekly quiz (quiz-aften, Tuesdays), karaoke (Wednesdays), comedy open mic, the Friday DJ (Fredags Beats), a concert, a creative workshop (croquis, bullet journal, knitting) or a big shared dinner (New Year, julefrokost). Reads the house's calendar on robertassociety.dk: each event's day, start, end, text, price and booking link, months ahead. Not what it offers every day (breakfast, games, Wine O'Clock, Mystery hour). Aarhus only. Read only."
---
<!-- version: 0.79.1 -->

# robertas

- `bin/robertas` (`bin/robertas.exe` on Windows) in this skill's folder is a CLI for https://robertassociety.dk; below, `robertas` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `robertas event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events whose title says they are cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | What is on at Roberta's Society, a hostel with a bar, a lobby and a small stage at Møllegade 3A in Aarhus, on a day or period, soonest first: the weekly quiz, karaoke, comedy open mic and Friday DJ, concerts, creative workshops and the big dinners, each with its start, text, price and booking link; not what the house offers every day |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Roberta's Society** (https://robertassociety.dk/event-kalender/), a hostel with a bar, a lobby and a small stage. Name it when you present a row, and always give the row's `url`. One run is two calls: the calendar for the period (one more for each further 42 days), and the texts of its events.

- **What there is:** a quiz on Tuesdays at 20, karaoke on Wednesdays at 20, a DJ in the lobby on Fridays at 18, stand-up open mic most Tuesdays at 19:30, and a few concerts, workshops and dinners a month.
- **Left out:** what the house offers on five or more weekdays (breakfast, pool and other games, Wine O'Clock, Mystery hour, the shared dinner Tuesday to Saturday), and a room closed for a private party.
- `date`, `time` and `endTime` are the calendar's, in Copenhagen time. `endTime` is null when it gives no end. The text of a weekly event may name another end.
- An event that repeats is one row a day, with the day in its `id` and `url`. The house takes out the days it does not hold it, but **around Christmas and New Year it may not have done so** (it had the Friday DJ on 25 December 2026): tell the user to ask the house about those days.
- `venue` and `address` are always the house's: a few events (a run, say) start elsewhere, as their text says.
- **Prices** are read from the event's own title and text: `free` is true (with `priceDKK` 0) when it says so, else `priceDKK` is the amount after a word such as «Pris». All three are null when it names no such price: say that it is not stated, never "free".
- `ticketUrl` is the event's booking button (Ticketbutler, Solab), null when there is none. On a free concert it may book the dinner before it: the text says so.
- `soldOut` is true when the title says so; the word is left out of `title`.
- **Cancelled and postponed events** (in the title) are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- `description` is the event's whole text, one paragraph per line.
- `complete: false` means something may be missing: `unreadable` counts events in the period that could not be read, the `--limit` cut the list, the period is over 168 days, or the calendar had nothing at all.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/robertas` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `robertas help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `robertas login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `robertas check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Booking a table, a game, a room or a ticket: never. Give the user the row's `url` or `ticketUrl`, where they do it themselves.
- The house's daily offers, opening hours and prices in the bar: the CLI leaves them out.
- Anything else in Aarhus: use `kultunaut event list --city aarhus`, or `alberts event list` for more stand-up.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site. The CLI never sends `POST /wp-json/*`; the user does it on the site.
- Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site. The CLI never sends `POST /wp-comments-post.php*`; the user does it on the site.
- Booking a table, a game or a ticket or sending anything to Roberta's Society is the user's own, on the site. The CLI never sends `/wp-admin/admin-post.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-admin/post.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-login.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/xmlrpc.php*`; the user does it on the site.
<!-- never:end -->
