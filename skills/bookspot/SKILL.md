---
name: bookspot
description: "Use when the user asks for a saunagus (a guided sauna session) with a single ticket at Havgus, the sauna ship on Holmen in Copenhagen, or in Aarhus (`--city aarhus`) at Surf Agency at Aarhus Lystbådehavn, or for Surf Agency's Social Run × Social Sauna, full moon ceremony or New Year's wellness, on a day, a weekend or in a period. Reads the public calendar of BookSpot, the booking system the saunas sell their sessions through: each session with start, end, the ticket price and, at Surf Agency, whether it is sold out. Read only."
---
<!-- version: 0.74.5 -->

# bookspot

- `bin/bookspot` (`bin/bookspot.exe` on Windows) in this skill's folder is a CLI for https://api.bookspot.io, the public API of the BookSpot booking widget; below, `bookspot` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `bookspot event list` | `[--from <from>]` first date a session is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a session is on, YYYY-MM-DD (default: the same as --from; at most 31 days in all)<br>`[--query <query>]` words that must all be in the title or the text (any case, accents ignored)<br>`[--include-cancelled]` also cancelled sessions (the booking lists none, so this changes nothing)<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--limit <n>]` most sessions to return (default 40) | Saunagus with a single ticket in Copenhagen on a day or period, soonest first, from the BookSpot booking of the sauna ship Havgus (Holmen), or in another city with --city (Aarhus: Surf Agency at the marina, also its run with sauna, full moon ceremony and gus master course): each session with start, end and the ticket price; not private events, hire or plain sauna time |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

| City | Sauna (`venue`) | Where | Sessions |
|---|---|---|---|
| kbh | Havgus | a ship at Krudtløbsvej 35, 1439 København K | Two hours of saunagus on board (250 kr.), about twice a week, now and then a ceremony, a New Year's gus or an evening of cold training |
| aarhus | Surf Agency | Fiskerivej 2F, 8000 Aarhus C | Saunagus of 75 minutes (160 kr.), one or two most days, a run with sauna on Tuesdays (95 kr.), a ceremony at full moon, New Year's wellness, a day's course for gus masters |

- **Each session is a row**: several gus a day are several rows. Give the user one line with the starts.
- **Only what one person can buy a ticket for:** private events, hot tubs, boards and rooms for hire, memberships and courses over several days are left out, and so are Surf Agency's Social Sauna (sauna time without a gus master) and its SUP lessons.
- **Prices:** `priceDKK` is the single ticket's price. Members of Havgus and holders of a punch card at Surf Agency pay less.
- `soldOut` is true when every place is booked; Surf Agency then has a waiting list. Havgus' booking just drops a session that is sold out, so one that is gone may be sold out: say so, not "cancelled".
- `ticketUrl` is the shop's whole booking calendar, where the user finds the day and books.
- `cancelled` is always false: the booking lists no cancelled sessions.
- `--query` searches the title and the text (`fuldmåne`, `klangskåle`).
- Each day with a session is a request, a second apart, so a period is at most 31 days and two weeks take about 20 seconds.
- `complete: false` means something may be missing: `unreadable` counts what could not be read (say so instead of "no more"), the `--limit` cut the list, or the period takes in today (the calendar drops a session once it has begun).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/bookspot` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `bookspot help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `bookspot login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `bookspot check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Booking a session, buying a voucher or joining a waiting list: never. Give the user the `ticketUrl`; they book in the sauna's booking.
- Private events, hire and plain sauna time: the CLI lists only sessions with a ticket for one person.
- Surf Agency's Gus & Pizza on Wednesdays: its neighbour Hantwerk sells the ticket, on its own website.
- Other saunas: `yogo event list` (with `--city aarhus` La Sauna and YO Studios), and in Copenhagen `flexybox event list`, `inipi event list`, `pluginheatclub event list`, `sjaellandsgadebad event list`, `saunasvala event list`, `rort event list`.
- Other shops that book through BookSpot: the CLI reads only the ones in the table.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Booking a session, buying a voucher, joining a waiting list, or changing anything at BookSpot is the user's own, in the shop's booking. The CLI never sends `POST /api/*orders*`; the user does it on the site.
- Booking a session, buying a voucher, joining a waiting list, or changing anything at BookSpot is the user's own, in the shop's booking. The CLI never sends `POST /api/*waitlist*`; the user does it on the site.
- Booking a session, buying a voucher, joining a waiting list, or changing anything at BookSpot is the user's own, in the shop's booking. The CLI never sends `PUT /*`; the user does it on the site.
- Booking a session, buying a voucher, joining a waiting list, or changing anything at BookSpot is the user's own, in the shop's booking. The CLI never sends `PATCH /*`; the user does it on the site.
- Booking a session, buying a voucher, joining a waiting list, or changing anything at BookSpot is the user's own, in the shop's booking. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
