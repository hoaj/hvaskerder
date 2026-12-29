---
name: eventbrite
description: "Use when the user asks what Eventbrite lists in Copenhagen or Aarhus: meetups, talks, workshops, game and chess nights, singles evenings, parties and other events sold or signed up for on Eventbrite, with date, start, place and a link. No prices, only whether an event is free. Read only."
---
<!-- version: 0.78.0 -->

# eventbrite

- `bin/eventbrite` (`bin/eventbrite.exe` on Windows) in this skill's folder is a CLI for https://www.eventbrite.dk; below, `eventbrite` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `eventbrite event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events that are cancelled<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--limit <n>]` most events to return (default 300) | Events that Eventbrite's search lists in Copenhagen or Aarhus on a day or period, soonest first: meetups, talks, workshops, games, parties and more, each with date, start, end, place, whether it is free (no prices) and a link to its page. Online events, guided tours, self-guided games, private bookings and test drives are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. Recover only on failure.

## What it needs

- **The events** come from the `eventbrite` program of https://github.com/hoaj/eventbrite-plugin. Install that plugin and set `EVENTBRITE_BIN` to its binary, unless it is on the path. This skill sends Eventbrite nothing itself.

## Reading the rows

- `free` true means Eventbrite's search of free events lists it; `free` null means unknown, never "not free". No row has a price: give the `url` for it.
- `soldOut` is null: the search does not say.
- **Left out:** online events, events without a place or outside the city, guided tours (Eventbrite's format "Tour"), self-guided scavenger hunts, escape and treasure games for visitors, private bookings, test drives of a shop's products, listings set up in a time zone whose clock differs from Copenhagen's (their start is not the city's), and cancelled events unless `--include-cancelled`.
- **Svendborg is not covered:** Eventbrite's search for it gives no event in Svendborg, only ones in Copenhagen and northern Germany.
- `complete: false`: rows may be missing. The period takes in today (Eventbrite drops an event once it has started), a page of the search could not be read, or there were more events than `--limit`.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/eventbrite` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `eventbrite help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `eventbrite login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `eventbrite check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- A keyword search, another place or online events: the `eventbrite` program of hoaj/eventbrite-plugin has them.
- A venue with its own source in this plugin: that has its whole programme.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- This skill sends Eventbrite nothing itself: the eventbrite program of hoaj/eventbrite-plugin reads it. The CLI never sends `/d/*`; the user does it on the site.
- This skill sends Eventbrite nothing itself: the eventbrite program of hoaj/eventbrite-plugin reads it. The CLI never sends `/e/*`; the user does it on the site.
- This skill sends Eventbrite nothing itself: the eventbrite program of hoaj/eventbrite-plugin reads it. The CLI never sends `/api/*`; the user does it on the site.
<!-- never:end -->
