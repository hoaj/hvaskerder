---
name: davidssamling
description: "Use when the user asks for a free guided tour of a museum in Copenhagen, what Davids Samling (The David Collection, by Kongens Have) holds on a day, a weekend or in a period, or a talk on Islamic art and culture: its free tours on Wednesday evenings and Saturdays and Sundays, some in English or Turkish, and the talks, films and concerts of Davids Bazar. Reads the museum's own calendar on davidmus.dk: title, day, start, end, text, whether it is full and where to reserve. No exhibitions and no opening hours. Read only."
---
<!-- version: 0.80.2 -->

# davidssamling

- `bin/davidssamling` (`bin/davidssamling.exe` on Windows) in this skill's folder is a CLI for https://www.davidmus.dk; below, `davidssamling` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `davidssamling event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title, the kind or the text (any case, accents ignored)<br>`[--include-cancelled]` also events the site marks as cancelled<br>`[--limit <n>]` most events to return (default 40) | What Davids Samling, the museum of Islamic art at Kongens Have in Copenhagen, holds on a day or period, soonest first: the free guided tours on Wednesday evenings and at weekends, some of them in English, and the talks, films and concerts of Davids Bazar, each date a row with its start and text; no exhibitions |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Davids Samling** (https://www.davidmus.dk/kalender). Name it when you present a row, and always give the row's `url`. One run is one request for the calendar, whose page carries about half a year, and one for the museum's times in its booking system, Understory.

- **What there is:** free guided tours of the collection (`type` «Gratis Omvisninger»), in the spring and autumn terms on Wednesdays at 18:00 and on Saturdays and Sundays at 13:00 and 14:00, and the talks, films and concerts of «Davids Bazar». A tour given twice a day is two rows.
- **Language:** a tour is in Danish unless its title or `description` says otherwise («Omvisning på tyrkisk»); an English title is a tour in English.
- `date` and `time` are Copenhagen time. `endTime` is the booking system's; it is null for what is not open for booking yet.
- `venue` and `address` are the museum's own.
- **Prices:** `free` is true (with `priceDKK` 0) for the tours. For Davids Bazar `priceText` is the booking system's lowest price («Fra 50 kr.»), null when it has none yet, and `priceDKK` and `free` are null: never call it free.
- `ticketUrl` is where a place on a free tour is reserved (at most 15 go on one); null for Davids Bazar, whose ticket link is on `url`. `soldOut` is true when the booking system has no place left; null can also mean that it did not answer.
- **Cancelled events** are left out unless you pass `--include-cancelled`; `cancelled` is only what the title says.
- **Left out:** exhibitions and private tours.
- `complete: false` means something may be missing: `unreadable` counts dates that could not be read, the `--limit` cut the list, the calendar is empty, or the period takes in today or earlier (the calendar drops what is over).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/davidssamling` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `davidssamling help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `davidssamling login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `davidssamling check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Reserving a tour or buying a ticket: never. Give the user the row's `ticketUrl` or `url`, where they do it themselves.
- Exhibitions, opening hours and private tours: the user finds them on https://www.davidmus.dk.
- Tours and talks at other museums: `nationalmuseet event list`, `smk event list`, `hirschsprung event list`, `kongeligesamling event list`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Reserving a tour, buying a ticket or sending anything to Davids Samling is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Reserving a tour, buying a ticket or sending anything to Davids Samling is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Reserving a tour, buying a ticket or sending anything to Davids Samling is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Reserving a tour, buying a ticket or sending anything to Davids Samling is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
