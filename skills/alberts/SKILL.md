---
name: alberts
description: "Use when the user asks about stand-up comedy in Aarhus at Alberts (Alberts Bar, Store Torv 3, Stand Up Comedy Aarhus, English Stand Up Comedy Aarhus) on a day, a week or in a period: the free open mic in Danish Monday to Thursday and in English on Sundays, or whether it is on a break. Reads the stand-up page on albertsbar.dk: each show's day, start and end, about two weeks ahead, without the shows in an announced break. Aarhus only. Read only."
---
<!-- version: 0.80.3 -->

# alberts

- `bin/alberts` (`bin/alberts.exe` on Windows) in this skill's folder is a CLI for https://albertsbar.dk; below, `alberts` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `alberts event list` | `[--from <from>]` first date a show is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a show is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also shows the page marks as cancelled or postponed<br>`[--limit <n>]` most shows to return (default 40) | The open mic stand-up shows at Alberts, a cellar bar at Store Torv 3 in Aarhus, on a day or period, soonest first: in Danish Monday to Thursday, in English on Sundays, free, about two weeks ahead, without those in a break the page tells of |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Alberts** (https://albertsbar.dk/stand-up/), a cellar bar under Store Torv. Name it when you present a row, and always give the row's `url`. One run is one load of the stand-up page.

- **What there is:** a free open mic with stand-up, in Danish Monday to Thursday at 20, in English on Sundays at 19:30 («English» in the title). Doors open at 18, there are no seats to book, and the first to come gets one.
- **Breaks:** the page lists its shows by the weekday, also those in a holiday break that only its text tells of. The CLI reads that text and leaves those shows out. `notices` is the text in the page's own words: when it is not empty, give the user what it says.
- **Words about a break that the CLI does not understand:** then it gives no show at all, `unreadable` counts them and `complete` is false. Tell the user what `notices` says, and to look at the page before going.
- `date`, `time` and `endTime` are Copenhagen time. `id` is the start: a show has no page of its own.
- `free` is true and `priceDKK` 0, as the page says of every show. `description` is the page's one line about the show; who performs is not known.
- A show the page marks as cancelled or postponed is left out unless you pass `--include-cancelled`; then `cancelled` is true on it.
- `complete: false` means something may be missing: words about a break or a show that could not be read (`unreadable`), a period that goes past the last show listed (about two weeks ahead) or takes in today or earlier (the page may drop tonight's show once it has begun), or the `--limit`.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/alberts` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `alberts help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `alberts login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `alberts check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Booking a table, tapas or a party: never. Give the user https://albertsbar.dk, where they do it themselves.
- The bar's opening hours, menu and prices: the CLI reads only the stand-up shows.
- Stand-up elsewhere in Aarhus: use `robertas event list` (an open mic most Tuesdays) or `kultunaut event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking a table or sending anything to Alberts is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Booking a table or sending anything to Alberts is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Booking a table or sending anything to Alberts is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking a table or sending anything to Alberts is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- The site's admin is not for this CLI: its robots.txt keeps it out. The CLI never sends `/umbraco*`; the user does it on the site.
<!-- never:end -->
