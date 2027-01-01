---
name: kbhfolkeuni
description: "Use when the user asks for a talk or lecture (foredrag, forelæsning) in Copenhagen or Frederiksberg by a researcher or an author, or what Københavns Folkeuniversitet (Folkeuniversitetet i København, fukbh.dk) has on a day, a Saturday or in a period: history, philosophy, art, architecture, literature, film, music, religion, society, health, psychology or science, a theme day (temadag), a talk with a film or a play, or a city walk in spring, at Domkirkens Hus, CBS or Københavns Universitet. Reads its programme: title, day, start, end, place, price, sold out and text. Only what is held once; no courses. Read only."
---
<!-- version: 0.80.2 -->

# kbhfolkeuni

- `bin/kbhfolkeuni` (`bin/kbhfolkeuni.exe` on Windows) in this skill's folder is a CLI for https://www.fukbh.dk; below, `kbhfolkeuni` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `kbhfolkeuni event list` | `[--from <from>]` first date a talk is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a talk is on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title, the subject, the teacher or the place (any case, accents ignored)<br>`[--include-cancelled]` also talks the site marks as cancelled<br>`[--limit <n>]` most talks to return (default 40) | The single talks and theme days of Københavns Folkeuniversitet (fukbh.dk) in Copenhagen and Frederiksberg on a day or period, soonest first: an evening or a Saturday on history, philosophy, art, literature, film, society, health or science, and city walks in spring, each with its start, end, place, price, whether it is full, and its text; open to everyone; no courses of several meetings and nothing in other towns |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Københavns Folkeuniversitet** (https://www.fukbh.dk/program). Name it when you present a row, and always give the row's `url`. One run reads every page of the programme for the months of the period (30 talks and courses a page, up to 16 pages for the whole year) and one page for each talk it returns, a second apart: ask for a period in one run, not for one day at a time.

- **What there is:** the talks that are held once, an evening (mostly 16:15 to 20:00) or a theme day (temadag, mostly a Saturday), and in spring a few city walks (byvandring). Anyone can come to one of them; one signs up and pays beforehand on `url`.
- **Left out:** courses of several meetings, the weeks (temauge, højskoleuge), and what is held in other towns (Lyngby, Hillerød, Frederikssund; a walk that starts in Jægersborg) or online.
- `date`, `time` and `endTime` are Copenhagen time.
- `venue` and `address` are the house; the room is the last line of `description` («Lokale: …»). `subject` is the part of the programme it is in.
- A **city walk** has the place where it starts as `venue`, and `address` and `area` null: the programme names no town there, so read `venue` before you call it a walk in Copenhagen.
- **Prices:** `priceDKK` and `priceText` are the one price the programme states.
- `soldOut` is true when no seat is to be had: the programme says «Venteliste», «Udsolgt» or «Lukket for tilmelding».
- **Cancelled talks** are left out unless you pass `--include-cancelled`.
- `complete: false` means something may be missing: `unreadable` counts talks whose day or place could not be read, the `--limit` cut the list, or the period takes in today or earlier (the programme may drop what is over). An empty answer with `complete: true` is a month with nothing, such as July.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/kbhfolkeuni` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `kbhfolkeuni help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `kbhfolkeuni login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `kbhfolkeuni check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Signing up, paying or joining a waiting list: never. Give the user the row's `url`, where they do it themselves.
- A course of several meetings: the user finds it on https://www.fukbh.dk/program.
- Folkeuniversitetet at Campus Emdrup and CBS (fuau.dk), or in Aarhus, is another association: use `folkeuni event list`. In Svendborg: `svendborgfolkeuni event list`.
- Workshops and tours of an evening school: use `aof event list`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Signing up for a talk, joining a waiting list or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Signing up for a talk, joining a waiting list or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Signing up for a talk, joining a waiting list or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Signing up for a talk, joining a waiting list or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
