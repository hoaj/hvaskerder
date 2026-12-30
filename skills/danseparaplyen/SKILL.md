---
name: danseparaplyen
description: "Use when the user asks where to dance or what the dance societies have on in Aarhus, on a day, a week or in a period: a swing or lindy hop practice evening, Balkan or folk dance, a ball (nytårsbal), 5Rhythms or a silent disco, salsa, blues, a single dance workshop or a free intro evening, or the BlaBla language exchange. Reads DanseParaplyen, the calendar Aarhus's dance societies share, on danseparaplyen.dk: each event's title, day, start, end, place, organiser, stated price, text and Facebook event, months ahead. Aarhus only. Read only."
---
<!-- version: 0.80.0 -->

# danseparaplyen

- `bin/danseparaplyen` (`bin/danseparaplyen.exe` on Windows) in this skill's folder is a CLI for https://danseparaplyen.dk; below, `danseparaplyen` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `danseparaplyen event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also events marked as cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | Dance and get-togethers in Aarhus on a day or period, soonest first, from the calendar its dance societies share: lindy hop and swing practice evenings, Balkan and folk dance, balls, 5Rhythms, single workshops, a language exchange, each with start, end, place, organiser, the price its text states and its Facebook event |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **DanseParaplyen** (https://danseparaplyen.dk/kalender/), the calendar that Aarhus's dance societies share. It takes in their Facebook events every night. Name it when you present a row, and always give the row's `url`. One run is two requests, however long the period: the calendar's page and its answer for the period.

- **What there is:** a few events a week, most of them weekly: Balkan dance on Sundays, Aarhus Lindy Hoppers' practice evenings on Mondays and some Fridays and Sundays; now and then a ball, a festival, a single workshop, a free intro evening or a concert to dance to. Most need no partner; the text says so.
- **Aarhus only:** the calendar also has events in other towns and in Norway. They are left out, and so is one that nothing in its place, title, organiser or text puts in Aarhus.
- **Also left out:** auditions, associations' general meetings, courses of several meetings, and workshops of several days, unless one may come to a part of it.
- `date`, `time` and `endTime` are Copenhagen time; an `endTime` before `time` is after midnight. An event of several days is on its first day only, with `endTime` null: its text has the programme.
- `venue` is null when the calendar gives only an address, and both are null when it gives only the town: the Facebook event says more.
- **Prices** are read from the text: `priceText` is the line that states it, `priceDKK` its first amount, `free` true when it says so. All are null when the text states none: say that it is not stated, never "free". An event of several days has no `priceDKK`, only the line. Free with a drink one must buy is `free` null.
- `ageFrom` is the lowest age the text states. The text can also say whom it is for (a workshop for women).
- `facebookUrl` is the event on Facebook, where one says one is coming. `ticketUrl` is the ticket shop when the calendar links to one; else a shop may be linked in the text.
- `soldOut` is true when the title says so; the word is left out of `title`.
- **Cancelled and postponed events** are left out unless you pass `--include-cancelled`; then `cancelled` is true on them. An event cancelled during the day is seen after the night, so point to the Facebook event.
- `complete: false` means something may be missing: `unreadable` counts events in the period that could not be read, the `--limit` cut the list, or the period takes in today or earlier (the calendar has no past events).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/danseparaplyen` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `danseparaplyen help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `danseparaplyen login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `danseparaplyen check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Signing up, buying a ticket or answering an invitation: never. Give the user the row's `url`, `facebookUrl` or `ticketUrl`, where they do it themselves.
- Weekly classes and courses, or a society's membership: the societies' own sites have them.
- Dance in Copenhagen: use `swingshoes event list`, `salsavida event list` or `tangodk event list`. Anything else in Aarhus: `kultunaut event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Signing up, paying or sending anything to DanseParaplyen or a dance society is the user's own, on the site. The CLI never sends `POST /wp-*`; the user does it on the site.
- Signing up, paying or sending anything to DanseParaplyen or a dance society is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Signing up, paying or sending anything to DanseParaplyen or a dance society is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Signing up, paying or sending anything to DanseParaplyen or a dance society is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-admin*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-login.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/xmlrpc.php*`; the user does it on the site.
<!-- never:end -->
