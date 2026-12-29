---
name: barer
description: "Use when the user asks for a pub quiz, music bingo, karaoke, beer pong, live music, a game night, stand-up open mic, a pool tournament or a social run at a bar in Copenhagen or Aarhus on a day, a week or in a period, or what is on at Proud Mary Pub or the bar of Copenhagen Downtown Hostel (Copenhagen), or at Den Gyldne Kro, Boulevarden, Café Guldhornene, Willi's, To Kolde, Café Smagløs (its concerts too), PV, Kælder Bar or Studenterbaren (Aarhus, with --city aarhus). Reads each bar's own website: a row for each date of a weekly night, with start, price, age limit and link where the page states them. Read only."
---
<!-- version: 0.77.0 -->

# barer

- `bin/barer` (`bin/barer.exe` on Windows) in this skill's folder is a CLI for the websites of bars in Copenhagen and Aarhus; below, `barer` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `barer event list` | `[--city <aarhus\|kbh>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also concerts (Aarhus) whose title says they are cancelled or postponed<br>`[--limit <n>]` most events to return (default 60) | The weekly nights at bars in Copenhagen, or in Aarhus with --city, on a day or period, soonest first: pub quizzes, music bingo, karaoke, beer pong, live music, a game night, a free stand-up open mic, a pool tournament and a 5 km run from a café. Copenhagen: Proud Mary Pub and the bar of Copenhagen Downtown Hostel. Aarhus: Den Gyldne Kro, Boulevarden, Café Guldhornene, Willi's, To Kolde, Café Smagløs (its concerts too), PV, Kælder Bar and Studenterbaren. Each with the start, price and age limit that the bar's page states |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: each bar's own website. Name the bar when you present a row, and give the row's `url`. One run is one load of each page that has a night in the period, and Café Smagløs's list of concerts.

- `--city`: Copenhagen's bars (`kbh`, the default) or Aarhus's (`aarhus`).
- **Weekly nights:** the pages hold no dates, only "every Tuesday at 20:00"; the CLI gives a row for each such day in the period. On every run the page must still state the weekday and the night, and the hour, price and age limit are read from it. A bar may skip a week without saying so on its page: before the user goes far for it, tell them to check with the bar.
- **Holidays:** no weekly night is given on 24, 25 and 26 December, New Year's Eve and New Year's Day, since no bar's page says that it is held then. The days a page says that the bar is closed are left out too (Studenterbaren's Christmas break). Other holidays, such as Easter, are not known to the CLI, and neither is a bar that is quiet between Christmas and New Year.
- `time` null: the bar states the weekday but no hour (Willi's). Say so, and never guess one.
- `free` true only where the page says that the night is free to join; null means that the price is not stated, not that it is free. Kælder Bar's tournament costs 30 kr. and wants a sign-up on its page.
- `ageFrom` is the bar's own limit for that weekday; null when it states none.
- **Concerts** (`category` `Koncert`) are, in Aarhus, dated events at Café Smagløs, with the café's text; the page names no price for most. Cancelled ones are left out unless you pass `--include-cancelled`.
- Proud Mary (Copenhagen) lets in guests from 20, and from 23 on Fridays and Saturdays; its nights are free to join, and booking a table makes sure of a place. Copenhagen Downtown Hostel's bar is open to anyone; its quiz and drag bingo every other Wednesday are not given, since the page does not say which Wednesdays.
- Studenterbaren's quiz is in Danish one week and in English the next; its page does not say which.
- `complete: false` means something may be missing: a page did not answer or was refused, a concert could not be read, the `--limit` cut the list, or the period begins before today. `notRead` names each night that gave no row, and why: "the page no longer states it" means that the night is off, not that it is missing. `unreadable` counts them.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/barer` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `barer help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `barer login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `barer check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Booking a table or signing up for a night: never. Give the user the row's `url`, where they do it themselves.
- What the bars offer without a day (darts, shuffleboard, games to borrow), football on the screen, their opening hours and their menus: not covered.
- To Kolde's football quiz: `quizforliv event list --city aarhus` has its dates and tickets. Camping's quiz and the jam at Café Smagløs are not covered: their pages do not agree on the day, or are out of date.
- Other quizzes in Copenhagen: `theglobe event list`, `tanken event list`, `quizforliv event list`.
- Other quizzes, karaoke and stand-up in Aarhus: `robertas event list`, `alberts event list`, `tanken event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking a table, signing up or sending anything to a bar is the user's own, on its site. The CLI never sends `POST /*`; the user does it on the site.
- Booking a table, signing up or sending anything to a bar is the user's own, on its site. The CLI never sends `PUT /*`; the user does it on the site.
- Booking a table, signing up or sending anything to a bar is the user's own, on its site. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking a table, signing up or sending anything to a bar is the user's own, on its site. The CLI never sends `DELETE /*`; the user does it on the site.
- Café Smagløs's robots.txt disallows it, and no Task needs it. The CLI never sends `/api/*`; the user does it on the site.
- Café Smagløs's robots.txt disallows it, and no Task needs it. The CLI never sends `/search*`; the user does it on the site.
- Café Smagløs's robots.txt disallows it, and no Task needs it. The CLI never sends `/config*`; the user does it on the site.
- Café Smagløs's robots.txt disallows it, and no Task needs it. The CLI never sends `/account*`; the user does it on the site.
- Café Smagløs's robots.txt disallows it, and no Task needs it. The CLI never sends `/commerce/*`; the user does it on the site.
- Café Smagløs's robots.txt disallows it, and no Task needs it. The CLI never sends `/static/*`; the user does it on the site.
<!-- never:end -->
