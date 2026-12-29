---
name: tanken
description: "Use when the user asks what is on at Tanken, the bar and kiosk on Nørrebro in Copenhagen (Tanken i Guldbergsgade, Ahornsgade 24) and in Aarhus (Tanken i Graven, `--city aarhus`), on a day, a week or in a period: its pub quiz on Wednesdays (TænkeTanken in Aarhus) and its 5 km run on Tuesdays (Tanken Runners), both without signing up. Reads the calendar on tankenkiosk.dk: each with date, start, end, place, text and link. Read only."
---
<!-- version: 0.78.0 -->

# tanken

- `bin/tanken` (`bin/tanken.exe` on Windows) in this skill's folder is a CLI for https://www.tankenkiosk.dk; below, `tanken` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `tanken event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--include-cancelled]` also activities whose title says they are cancelled or postponed<br>`[--limit <n>]` most activities to return (default 40) | The activities of the bar and kiosk Tanken in Copenhagen (Tanken i Guldbergsgade, Ahornsgade 24), or in Aarhus (Tanken i Graven, Graven 26) with --city, on a day or period, soonest first: its weekly pub quiz and its weekly 5 km run (Tanken Runners), each with start, end and text |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Tanken** (https://www.tankenkiosk.dk/pages/aktiviteter/aktiviteter.html). Name it when you present a row, and give the row's `url`. One run is one load of the calendar's script and one page for each activity it finds, a second apart.

- **Weekly rules:** the calendar holds no dates, only "every Tuesday at 17:00"; the CLI gives a row for each such day in the period, as the site's own calendar does. The rules know no holidays: around Christmas, New Year and Easter, tell the user to check with the bar. An activity on a single date is read too, when the calendar gets one.
- **Two places:** Tanken i Guldbergsgade (the house is Ahornsgade 24, Copenhagen) by default, Tanken i Graven in Aarhus with `--city aarhus`. `TænkeTanken` is the quiz in Aarhus.
- **Prices:** the site names none and never says that an activity is free, so `priceDKK` and `free` are null: say that the price is not stated. Its pages say that nobody signs up, and that the runners get a free drink.
- `description` is the text of the activity's page, in Danish; null when that page could not be read.
- **Cancelled activities** are left out unless you pass `--include-cancelled`; `cancelled` is true only when the title says so.
- `complete: false` means something may be missing: `unreadable` counts the place's activities with no readable day or start, the `--limit` cut the list, the period begins before today, or the calendar has no activity at all.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/tanken` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `tanken help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `tanken login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `tanken check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Booking a table or a party, or buying in the webshop: never. Give the user https://www.tankenkiosk.dk, where they do it themselves.
- Tanken in Odense (Vestergade), its opening hours and its menu: not covered.
- Other pub quizzes: `quizforliv event list`, `kappabar event list`, `theglobe event list` (Copenhagen), `robertas event list` (Aarhus). Other free runs: `cykom event list`, `luma event list` (Copenhagen).
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying in the webshop, booking or sending anything to Tanken is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying in the webshop, booking or sending anything to Tanken is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying in the webshop, booking or sending anything to Tanken is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying in the webshop, booking or sending anything to Tanken is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
