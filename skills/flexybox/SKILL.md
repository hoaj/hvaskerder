---
name: flexybox
description: "Use when the user asks for a saunagus (a guided sauna session) in Copenhagen with a single ticket, or what is on at Sauna House (Dunkerquegade, Nordhavn), on a day, a weekend or in a period. Reads the public schedule of Flexybox, the booking system the studio sells its sessions through: each session with start, end, the ticket price and whether it is sold out. Read only."
---
<!-- version: 0.80.0 -->

# flexybox

- `bin/flexybox` (`bin/flexybox.exe` on Windows) in this skill's folder is a CLI for https://flexybox-proxy.azurewebsites.net, the public API of the Flexybox booking pages; below, `flexybox` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `flexybox event list` | `[--from <from>]` first date a session is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a session is on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title or the text (any case, accents ignored)<br>`[--include-cancelled]` also sessions the studio has cancelled<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--limit <n>]` most sessions to return (default 40) | Saunagus with a single ticket in Copenhagen on a day or period, soonest first, from the Flexybox booking of Sauna House (Nordhavn), or in Aarhus with --city (its house at Aarhus Ø, which opens in early 2027): each session with start, end, the ticket price and whether it is sold out; not private events or what only members can book |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

| Studio (`venue`) | Where | Sessions |
|---|---|---|
| Sauna House | Dunkerquegade 31, 2150 Nordhavn | Relax, Hot, Ekstra hot, Energy and Herbal ritual saunagus of an hour, now and then a theme or New Year's gus, a ritual or Sauna Stretch & Flow |
| Sauna House Aarhus Ø (`--city aarhus`) | Helga Pedersens Gade 37, 8000 Aarhus C | opens in early 2027; no sessions before that |

- **Each session is a row**: several gus a day are several rows. Give the user one line with the starts.
- **Only what anyone can buy a ticket for:** a session is a row only when the studio sells a single ticket for it. What only members book (the Dóttir yoga classes, "gratis for medlemmer"), private events (`Privat event`, a sauna hired for a group) and its house in Aarhus are left out.
- **Prices:** `priceDKK` is the single ticket's price (265 kr. for a gus). Members pay otherwise: say the price is for a single ticket.
- `soldOut` is true when every seat is booked; the booking has a waiting list.
- `ticketUrl` books the session itself in Flexybox's shop.
- `cancelled` is true for a session the studio has cancelled; such sessions are left out unless you pass `--include-cancelled`.
- `--query` searches the title and the text (`herbal`, `nytår`).
- `complete: false` means something may be missing: `unreadable` counts sessions that could not be read (say so instead of "no more"), the `--limit` cut the list, or the period takes in today (the schedule may drop a session once it has begun).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/flexybox` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `flexybox help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `flexybox login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `flexybox check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Booking a session, buying a ticket or a membership: never. Give the user the `ticketUrl`; they book in the studio's booking.
- Memberships, members' sessions, private events and renting a sauna: the CLI lists only sessions with a single ticket.
- Other saunas: `yogo event list` (Butchers Heat, Sidste Mole, Hitaya, Innercise, Sauna Yard, Sauna Club Sydhavn, Analog Sauna, Hot n' Cold Nordhavn), `inipi event list` (Inipi), `pluginheatclub event list` (Plugin Heat Club), `sjaellandsgadebad event list`, `saunasvala event list`, `rort event list`.
- Other studios that book through Flexybox (fitness, yoga): the CLI reads only the ones in the table.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking a session, buying a ticket or a membership, or sending anything to Flexybox is the user's own, in the studio's booking. The CLI never sends `POST /*`; the user does it on the site.
- Booking a session, buying a ticket or a membership, or sending anything to Flexybox is the user's own, in the studio's booking. The CLI never sends `PUT /*`; the user does it on the site.
- Booking a session, buying a ticket or a membership, or sending anything to Flexybox is the user's own, in the studio's booking. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking a session, buying a ticket or a membership, or sending anything to Flexybox is the user's own, in the studio's booking. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
