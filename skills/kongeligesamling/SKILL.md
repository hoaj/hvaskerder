---
name: kongeligesamling
description: "Use when the user asks what is held at a royal castle in Copenhagen (Christiansborg Slot, Amalienborgmuseet, Rosenborg Slot, De Kongelige Stalde, Det Kongelige Festkøkken, Ruinerne) on a day, a weekend or in a period: a special tour, slow looking, a talk, a wine tasting, a drawing or craft evening, a concert, a sound bath, or what there is for children in the winter and Easter holidays. Reads Den Kongelige Samling's own calendar on denkongeligesamling.dk: title, day, start, end, castle and room, price, sold out, ticket link. No exhibitions, no opening hours, nothing for members only. Read only."
---
<!-- version: 0.80.2 -->

# kongeligesamling

- `bin/kongeligesamling` (`bin/kongeligesamling.exe` on Windows) in this skill's folder is a CLI for https://denkongeligesamling.dk; below, `kongeligesamling` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `kongeligesamling event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title, the kind, the castle or the short text (any case, accents ignored)<br>`[--include-cancelled]` also events the site marks as cancelled<br>`[--limit <n>]` most rows to return (default 40) | What is held at the royal castles in Copenhagen, Christiansborg Slot, Amalienborgmuseet and Rosenborg Slot, on a day or period, soonest first: special tours, slow looking, talks (Kammeret), wine tastings in the royal kitchen, drawing and craft evenings, concerts and what there is for children in the holidays, each start as a row with its hours, price and whether it is sold out; no exhibitions, no daily tours and nothing for members only |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Den Kongelige Samling** (https://denkongeligesamling.dk). Name it when you present a row, and always give the row's `url`. One run is one request for the calendar and one for the page of each event in the period, a second apart.

- **What there is:** what the three castles in Copenhagen hold at a set time: Christiansborg Slot, Amalienborgmuseet and Rosenborg Slot. `type` is the museum's own series: «Kammeret» and «Morgenkammeret» are talks, «Spisekammeret» wine tastings, «Kgl Værksted» drawing and craft, «Musikkammeret» concerts, «Kgl Sans» slow looking and the like, «Kgl Børn» for children.
- **Days:** the calendar has only the first and last day of a series; the days come from the words of the event's page («6. og 7. januar kl. 10.00, 12.00 …», «Lørdage og søndage i januar»), a row per start. Words it cannot read, such as days with hours of their own, make the event `unreadable`. A span is never shown as an event on each of its days.
- **Series on «udvalgte dage»** (selected days): the page does not say which, so only the first is a row, on the calendar's own first day. Tell the user that there are more dates, on `url`.
- `undated` names the events of the period whose days are only in the ticket office: name them if they fit, and send the user to `url` for the days.
- `date`, `time` and `endTime` are Copenhagen time. `time` is null when the page states no hour, and `endTime` when it states no end: never guess one. When the doors open is not a start.
- `venue` is the castle; the room is in `description` («Lokation: …»), with the language and how long it takes when the page says so.
- **Prices:** `priceDKK` is what everyone pays, `priceText` the page's words, with the price for members of its club, for students and for those under 25. It is null when the entrance to the castle comes on top («30 kr. + entré», «Alm. entrébillet»): say so. `free` is true only when the page says so of everyone; null is unknown, not free.
- `soldOut` is true when the calendar says so, for the event as a whole. `ticketUrl` is the museum's ticket office.
- **Cancelled events** are left out unless you pass `--include-cancelled`.
- **Left out:** exhibitions, the tours a castle holds every day of the year («Daglig rundvisning»), what is only for the members of the club, and Koldinghus, Fredensborg Slot and Eremitageslottet, which are in other towns.
- `complete: false` means something may be missing: `unreadable` counts the events whose days the CLI could not read, the `--limit` cut the list, the calendar is empty, or the period takes in today or earlier (the calendar drops what is over).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/kongeligesamling` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `kongeligesamling help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `kongeligesamling login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `kongeligesamling check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket or joining the club: never. Give the user the row's `ticketUrl` or `url`, where they do it themselves.
- Exhibitions, opening hours and the daily tours: the user finds them on https://denkongeligesamling.dk.
- Tours and talks at other museums: `nationalmuseet event list`, `smk event list`, `davidssamling event list`, `hirschsprung event list`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket, joining the club or sending anything to Den Kongelige Samling is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying a ticket, joining the club or sending anything to Den Kongelige Samling is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket, joining the club or sending anything to Den Kongelige Samling is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket, joining the club or sending anything to Den Kongelige Samling is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
