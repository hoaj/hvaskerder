---
name: meetup
description: "Use when the user asks what Meetup's groups hold in person in Copenhagen or Aarhus: social runs, hikes, language cafés, talks, philosophy and book clubs, game nights, art and cocktail evenings, with date, start, place, the group and a link to sign up. No prices but a fee in DKK. Read only."
---
<!-- version: 0.80.1 -->

# meetup

- `bin/meetup` (`bin/meetup.exe` on Windows) in this skill's folder is a CLI for https://www.meetup.com; below, `meetup` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `meetup event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events that are cancelled<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--limit <n>]` most events to return (default 300) | Events that Meetup's groups hold in person in Copenhagen or Aarhus on a day or period, soonest first: social runs, hikes, language cafés, talks, philosophy and book clubs, games, art nights and more, each with date, start, end, place, the group and a link to sign up. Online events, private groups' events and those whose place is sent only to those who sign up are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## What it needs

- **The events** come from the `meetup` program of https://github.com/hoaj/meetup-plugin. Install that plugin and set `MEETUP_BIN` to its binary, unless it is on the path. This skill sends Meetup nothing itself.

## Reading the rows

- One search a day: Meetup's search of a longer period stops at about 46 events and leaves some out.
- `free` is null: an event without a Meetup fee may still be paid at the place. `priceText` is "No Meetup fee" then, a hint and no price: read the description for one. `priceDKK` is the Meetup fee when it is in DKK; a fee in another currency is left out, since groups set it in their own account's currency.
- `soldOut` is true when the RSVPs are closed or the places are taken (a waitlist may be open); null otherwise.
- `categories` are the group's category and the event's topics; `group` is the group's name.
- **Left out:** online events, events without a point or outside the city (the postcode, from the address when Meetup's field holds a placeholder, else the town), private groups' events, events whose place is sent only to those who sign up, and cancelled events unless `--include-cancelled`.
- **Svendborg is not covered:** Meetup lists no event there.
- `complete: false`: rows may be missing. The period takes in today (Meetup drops an event once it has started), a day could not be read, or there were more events than `--limit`.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/meetup` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `meetup help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `meetup login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `meetup check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- A keyword search, another place, online events, a group's events or its profile: the `meetup` program of hoaj/meetup-plugin has them.
- A group's members or attendee lists: neither this skill nor that program reads them.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- This skill sends Meetup nothing itself: the meetup program of hoaj/meetup-plugin reads it. The CLI never sends `/gql2`; the user does it on the site.
- This skill sends Meetup nothing itself: the meetup program of hoaj/meetup-plugin reads it. The CLI never sends `/*/events/*`; the user does it on the site.
- This skill sends Meetup nothing itself: the meetup program of hoaj/meetup-plugin reads it. The CLI never sends `/find/*`; the user does it on the site.
<!-- never:end -->
