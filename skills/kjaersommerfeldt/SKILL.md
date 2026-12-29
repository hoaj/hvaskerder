---
name: kjaersommerfeldt
description: "Use when the user asks for a wine tasting (vinsmagning, champagnesmagning) in Copenhagen or Aarhus (`--city aarhus`), or what is on at the wine shop Kjær & Sommerfeldt (Gl. Mønt, Skovvejen), on a day, a week or in a period: Champagne, Burgundy, Riesling, a beginners' evening (Grundskole i vin), its wine festival. Reads the shop's list of tastings: each with date, start, end, place, price, text and whether it is sold out, months ahead. Read only."
---
<!-- version: 0.76.1 -->

# kjaersommerfeldt

- `bin/kjaersommerfeldt` (`bin/kjaersommerfeldt.exe` on Windows) in this skill's folder is a CLI for https://www.kjaersommerfeldt.dk; below, `kjaersommerfeldt` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `kjaersommerfeldt event list` | `[--from <from>]` first date a tasting is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a tasting is on, YYYY-MM-DD (default: the same as --from)<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--include-cancelled]` also tastings whose title says they are cancelled or postponed<br>`[--limit <n>]` most tastings to return (default 40) | The wine tastings of the wine shop Kjær & Sommerfeldt in Copenhagen (Gl. Mønt 4), or in Aarhus (Skovvejen 2A) with --city, on a day or period, soonest first: Champagne, Burgundy, Riesling, beginners' evenings (Grundskole i vin) and its wine festival, each with start, end, place, price and whether it is sold out; not its WSET courses |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Kjær & Sommerfeldt** (https://www.kjaersommerfeldt.dk/smagninger/c-35736/), a wine shop with a list of tastings for each city. Name it when you present a row, and always give the row's `url`. One run is one load of the city's list.

- **What there is:** one to four tastings a week, half a year ahead, most of two hours on a Thursday or Friday at 17 or a Saturday afternoon, and the wine festival in February.
- `venue` and `address` are the tasting's own: the shop (Gl. Mønt 4 in Copenhagen, Skovvejen 2A in Aarhus), or where the wine festival is.
- `priceDKK` is one ticket. It is null when the card shows no price: say that it is not stated, never "free".
- `soldOut` is true when the shop sells no more tickets. In Copenhagen most are sold out weeks ahead, so say which still have tickets.
- `title` is the shop's, without the tasting's own date. `description` is the list's short text, in Danish; the wines are on the tasting's page.
- `url` and `ticketUrl` are both the tasting's page, which sells the ticket.
- **Courses are left out:** WSET Level 1 and 2 run over several days with an exam and are sold as one. «Grundskole i vin» is a single evening, and is there.
- **Cancelled and postponed tastings** are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- `complete: false` means something may be missing: `unreadable` counts tastings in the period (or with no readable date) that could not be read, the `--limit` cut the list, the list has no tasting at all, or the period takes in today or earlier (the list is of upcoming tastings, and may drop today's once it has begun).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/kjaersommerfeldt` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `kjaersommerfeldt help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `kjaersommerfeldt login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `kjaersommerfeldt check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket or wine, or booking a private tasting: never. Give the user the row's `url`, where they do it themselves.
- The shop's tastings in Odense, and its WSET courses: not covered.
- Wines, prices of wine and opening hours: the CLI reads only the lists of tastings.
- Other tastings: `smagfoerst event list` (Aarhus), `sydhavnensvinbar event list` (Copenhagen), `taphouse event list` (beer, Copenhagen).
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket or wine, or sending anything to Kjær & Sommerfeldt, is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying a ticket or wine, or sending anything to Kjær & Sommerfeldt, is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket or wine, or sending anything to Kjær & Sommerfeldt, is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket or wine, or sending anything to Kjær & Sommerfeldt, is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- The shop's robots.txt disallows this part of the site. The CLI never sends `/konto/*`; the user does it on the site.
- The shop's robots.txt disallows this part of the site. The CLI never sends `/*sog/*`; the user does it on the site.
<!-- never:end -->
