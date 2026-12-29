---
name: smagfoerst
description: "Use when the user asks for a wine, Champagne, port, rum, whisky or gin tasting (vinsmagning, romsmagning, ginsmagning) or a blind tasting in Aarhus, or what is on at the wine shop Smag Først (Jægergårdsgade 32), on a day, a week or in a period. Reads the tastings its shop sells tickets for: each with date, start, end, price, text and whether it is sold out, about three months ahead. Aarhus only. Read only."
---
<!-- version: 0.78.1 -->

# smagfoerst

- `bin/smagfoerst` (`bin/smagfoerst.exe` on Windows) in this skill's folder is a CLI for https://smagfoerst.dk; below, `smagfoerst` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `smagfoerst event list` | `[--from <from>]` first date a tasting is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a tasting is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also tastings whose name says they are cancelled or postponed<br>`[--limit <n>]` most tastings to return (default 40) | The tastings of the wine shop Smag Først (Jægergårdsgade 32, Aarhus) on a day or period, soonest first: wine, Champagne, port, rum, whisky, gin, blind tastings and the small Saturday afternoons (Inde i Varmen), each with start, end, price, whether it is sold out, and text |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Smag Først** (https://smagfoerst.dk/planlagte-smagninger-aarhus/), a wine shop that holds tastings. Name it when you present a row, and always give the row's `url`. One run is one search of the shop's products for each year of the period.

- **What there is:** two or three tastings a week: an evening of two hours at 19 (wine, Champagne, port, rum, whisky, gin, a blind tasting on the first Thursday of the month), and «Inde i Varmen», a Saturday afternoon with at most 10 guests.
- `date` is the one in the tasting's name. The text and the web address now and then carry another tasting's date: go by `date`.
- `endTime` is about when it ends («til ca. 21.00»). `time` and `endTime` are null when the text gives no hours.
- `venue` and `address` are the shop's, unless the text names another place.
- `priceDKK` is one ticket. It is null when the shop gives no price: say that it is not stated, never "free".
- `soldOut` is true when the shop has no more tickets.
- `url` and `ticketUrl` are both the tasting's page, which sells the ticket.
- **Cancelled and postponed tastings** are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- `complete: false` means something may be missing: `unreadable` counts tastings with no readable date in their name, the `--limit` cut the list, the shop had more products than were read, or the period begins before today.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/smagfoerst` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `smagfoerst help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `smagfoerst login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `smagfoerst check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket or wine, or booking a private tasting or the cellar: never. Give the user the row's `url`, where they do it themselves.
- Wine and spirits for sale, gift cards and opening hours: the CLI reads only the dated tastings.
- Other wine tastings in Aarhus: `kjaersommerfeldt event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket or wine, or sending anything to Smag Først, is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying a ticket or wine, or sending anything to Smag Først, is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket or wine, or sending anything to Smag Først, is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket or wine, or sending anything to Smag Først, is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-admin*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-login.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/xmlrpc.php*`; the user does it on the site.
<!-- never:end -->
