---
name: hirschsprung
description: "Use when the user asks what Den Hirschsprungske Samling (The Hirschsprung Collection, the art museum in Østre Anlæg, Copenhagen Ø) holds on a day, a Sunday or in a period: the guided tour most Sundays at 14 on the Skagen painters, P.S. Krøyer, Hammershøi, women in art or the current exhibition, talks, creative workshops and the late openings Hirschsprung LATE on the last Thursday of the month. Reads the museum's own list on hirschsprung.dk: title, day, start, end, price, ticket link and text. No exhibitions and no opening hours. Read only."
---
<!-- version: 0.80.3 -->

# hirschsprung

- `bin/hirschsprung` (`bin/hirschsprung.exe` on Windows) in this skill's folder is a CLI for https://www.hirschsprung.dk; below, `hirschsprung` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `hirschsprung event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title or the kind (any case, accents ignored)<br>`[--include-cancelled]` also events the site marks as cancelled<br>`[--limit <n>]` most events to return (default 40) | What Den Hirschsprungske Samling, the museum of Danish Golden Age and Skagen painting in Østre Anlæg in Copenhagen, holds on a day or period, soonest first: the guided tour most Sundays, talks, creative workshops and the late openings Hirschsprung LATE, each date a row with its hours, price and text; no exhibitions |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Den Hirschsprungske Samling** (https://www.hirschsprung.dk/det-sker). Name it when you present a row, and always give the row's `url`. One run is one request for the list and one for the page of each event in the period, a second apart.

- **What there is:** a guided tour of 45 minutes most Sundays at 14:00, now and then on another day, and a few times a season a talk, a workshop or a Hirschsprung LATE evening. `type` is the museum's word (Omvisning, Foredrag, Workshop, Arrangement), null when it gives none. The museum adds a month or two at a time, so an empty period further ahead only means that it is not announced yet.
- `date`, `time` and `endTime` are Copenhagen time; `endTime` is null when the list has none, and `time` when it has only the day. The page of a tour is shared by all its dates.
- `venue` and `address` are the museum's own, from the foot of the page.
- **Prices:** `priceText` is the page's words. A tour comes with the entrance ticket («Normal entrébillet til museet»), which the page does not price: then `priceDKK` and `free` are null, so never call it free. `priceDKK` is the price of an ordinary ticket when that is all one pays; «Entré til museet, herudover: …» is on top of the entrance and stays words. `free` is true only when the page says that the event is free.
- **Places on a tour** are few and handed out at the museum half an hour before (`description` says so). `ticketUrl` is the museum's ticket office for what is sold ahead.
- `soldOut` and `cancelled` are what the title or the page says; cancelled events are left out unless you pass `--include-cancelled`.
- **Left out:** exhibitions, and what is only for holders of the year's ticket.
- `complete: false` means something may be missing: `unreadable` counts events whose day or page could not be read, the `--limit` cut the list, or the period takes in today or earlier.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/hirschsprung` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `hirschsprung help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `hirschsprung login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `hirschsprung check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket or signing up: never. Give the user the row's `ticketUrl` or `url`, where they do it themselves.
- Exhibitions, opening hours and what the entrance costs: the user finds them on https://www.hirschsprung.dk.
- Tours and talks at other museums: `nationalmuseet event list`, `smk event list`, `davidssamling event list`, `kongeligesamling event list`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket, signing up or sending anything to Den Hirschsprungske Samling is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying a ticket, signing up or sending anything to Den Hirschsprungske Samling is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket, signing up or sending anything to Den Hirschsprungske Samling is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket, signing up or sending anything to Den Hirschsprungske Samling is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
