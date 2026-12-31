---
name: faellesskabetshus
description: "Use when the user asks what is on at Fællesskabets Hus, the community house at Ringen 6 in Nye (Aarhus N), on a day, a week or in a period, or for drop-in yoga, breathing and meditation, a dance evening, a concert or a film for children in the north of Aarhus. Reads the house's own calendar on faellesskabetshus.dk: each event with start, end, price and text. Not the church services held there. Read only."
---
<!-- version: 0.80.1 -->

# faellesskabetshus

- `bin/faellesskabetshus` (`bin/faellesskabetshus.exe` on Windows) in this skill's folder is a CLI for https://faellesskabetshus.dk; below, `faellesskabetshus` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `faellesskabetshus event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events the house marks as cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | What is on at Fællesskabets Hus, the community house at Ringen 6 in Nye (Aarhus N), on a day or period, soonest first: drop-in yoga, breathing and meditation, dance evenings, concerts, films for children, ceremonies, each with start, end, price and text; church services, private hire and courses are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Fællesskabets Hus** (https://faellesskabetshus.dk/). Name it when you present a row, and always give the row's `url`. One run is one request for up to 50 events.

- **What there is:** yoga on Tuesday afternoons, breathing and meditation on Thursday evenings, and now and then a dance evening, a concert, a ceremony or a film for children.
- `date`, `time` and `endTime` are Copenhagen time. The calendar holds when the house is booked: where the text gives the event's own hours («kl. 18-21»), those are the row's, and `endTime` is null where the text gives only a start.
- An event the house wrote with no title takes its name from its one line of text.
- **Prices:** `priceDKK` is one evening's price, from the text or the calendar's own field; a card for ten times is only in `description`. `free` is true only where the page says so; null is an unknown price, not a free one.
- **Cancelled events** are left out unless you pass `--include-cancelled`; then `cancelled` is true on them. The title or the first words of the text say so, as they do of `soldOut`.
- Left out: church services, private hire, what the house books for itself (meetings, getting ready, cleaning, tours for one party), and courses of several meetings that one cannot drop in to.
- `complete: false` means something may be missing: `unreadable` counts events whose start could not be read or that run over several days, the `--limit` or the paging cut the list, or the period takes in today or earlier.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/faellesskabetshus` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `faellesskabetshus help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `faellesskabetshus login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `faellesskabetshus check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Hiring the house: the user writes to it on https://faellesskabetshus.dk.
- Church services: the user finds them in the house's calendar.
- Other concerts, yoga and family events in Aarhus: `kultunaut event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking the house, signing up or sending anything to Fællesskabets Hus is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Booking the house, signing up or sending anything to Fællesskabets Hus is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Booking the house, signing up or sending anything to Fællesskabets Hus is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking the house, signing up or sending anything to Fællesskabets Hus is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- The site's back end is not for this CLI. The CLI never sends `/wp-admin*`; the user does it on the site.
- The site's back end is not for this CLI. The CLI never sends `/wp-login.php*`; the user does it on the site.
<!-- never:end -->
