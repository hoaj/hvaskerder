---
name: aarhusklatreklub
description: "Use when the user wants to try climbing or bouldering in Aarhus without being a member of a club, alone, with friends or with children, or asks when Aarhus Klatreklub in Brabrand has an open Friday (Åben fredag, 16:00-19:00, shoes and harness lent), on a day or in a period. Reads the club's calendar and what its front page says of the open Friday: date, start, end, price, who may come and the equipment. Read only."
---
<!-- version: 0.78.1 -->

# aarhusklatreklub

- `bin/aarhusklatreklub` (`bin/aarhusklatreklub.exe` on Windows) in this skill's folder is a CLI for https://aarhusklatreklub.klub-modul.dk; below, `aarhusklatreklub` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `aarhusklatreklub event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also what is called off (the calendar drops it, so this changes nothing)<br>`[--limit <n>]` most open Fridays to return (default 40) | The open Fridays of Aarhus Klatreklub (Karen Blixens Boulevard 27E, Brabrand) on a day or period, soonest first: an afternoon when anyone may climb and boulder without being a member, with start, end, price and what the club says about children and equipment |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Aarhus Klatreklub** (https://www.aarhusklatreklub.dk). Name it when you present a row, and give the row's `url`. One run is one call to the club's calendar and one load of its front page.

- Only the entries called **ÅBEN FREDAG** are here: anyone may come, and volunteers help beginners. The rest of the calendar (teams, courses, yoga, the introduction evening, school visits) is for members and is left out.
- **Days off:** the front page says that July and the Christmas holiday are exceptions, though the calendar may still have the Fridays there, so they are left out, as is a day the page says is off ("ingen åben fredag den 26. marts") and a closing day of the calendar. Exceptions are announced on the front page: tell the user to look before going.
- **Price and children:** `priceDKK` and `priceText` are the front page's, shoes and harness included. `description` is its whole text, in Danish: children and young people under 18 must come with an adult, who may bring up to three, and climbing on the high walls alone takes a certificate.
- `cancelled` is always false: a Friday that is off is not in the calendar, so `--include-cancelled` changes nothing.
- `complete: false` means something may be missing: `unreadable` counts entries whose start could not be read, the `--limit` cut the list, or the period begins before today.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/aarhusklatreklub` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `aarhusklatreklub help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `aarhusklatreklub login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `aarhusklatreklub check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Joining the club or signing up for one of its courses: never. Give the user https://www.aarhusklatreklub.dk, where they do it themselves.
- Climbing on other days, or in Copenhagen: not covered.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Signing up, paying or joining the club is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Signing up, paying or joining the club is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Signing up, paying or joining the club is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Signing up, paying or joining the club is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- Klubmodul's robots.txt disallows it. The CLI never sends `/cms/ProfilePlaygroundBooking.aspx*`; the user does it on the site.
- www.aarhusklatreklub.dk's robots.txt disallows it. The CLI never sends `/api/*`; the user does it on the site.
<!-- never:end -->
