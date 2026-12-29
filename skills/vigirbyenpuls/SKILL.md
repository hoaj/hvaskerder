---
name: vigirbyenpuls
description: "Use when the user asks what is on at Aarhus Kommune's swimming halls or its ice rinks, on a day, a week or in a period: saunagus at Badeanstalten Spanien (Tuesdays and Thursdays) and Aarhus Svømmestadion, Spanien's yoga og velvære, Nytårskur or Valentinsgus, a disco on the ice in Aarhus Skøjtehal, Isdisco, fastelavn or another event at Skøjtebanen by Musikhuset, or a pool party for children at Lyseng Svømmebad. Reads the halls' pages on vigirbyenpuls.dk: each event with date, start, end, price, age, place and ticket link. Read only."
---
<!-- version: 0.78.0 -->

# vigirbyenpuls

- `bin/vigirbyenpuls` (`bin/vigirbyenpuls.exe` on Windows) in this skill's folder is a CLI for https://vigirbyenpuls.dk; below, `vigirbyenpuls` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `vigirbyenpuls event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also what its page says is cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | The events of Aarhus Kommune's swimming halls and its ice rinks on a day or period, soonest first: the weekly saunagus of Badeanstalten Spanien and Aarhus Svømmestadion, Spanien's yoga and themed evenings (Nytårskur, Valentinsgus), the discos on the ice of Aarhus Skøjtehal, Isdisco and the other events of the rink by Musikhuset, the pool party for children at Lyseng; with start, end, price and age |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Vigirbyenpuls** (https://vigirbyenpuls.dk), the site of Aarhus Kommune's sports and leisure halls. Name it when you present a row, and give the row's `url`, the event's page, and its `ticketUrl` when there is one. One run reads the sitemap, each event's page (about 18) and the opening hours of the ice hall and of the halls with weekly events, a second apart, so it takes about 25 seconds: ask for a whole period at once.

- **Weekly events:** the saunagus of Spanien and Svømmestadion is a rule in the page's text ("Hver tirsdag kl. 18.00-19.30"), read anew in each run; the CLI gives a row for each such day in the period. It leaves out 24, 25, 26 and 31 December and 1 January, the days its own page excepts ("dog ikke den 5. januar", "ingen gus i uge 7"), the days the hall's opening hours say it is closed, and those it closes before the gus ends. A gus can still be sold out or called off without its page saying so: point to the `ticketUrl`.
- **Discos on the ice** in Aarhus Skøjtehal (Gøteborg Allé 15), about two evenings a month from October to April, are read from the hall's opening hours, their price from its price list. A Friday has two: `Fredags-isdisco: familiedisco`, then one from 12 years. Everyone pays the entrance, also those who only watch; skates cost extra. The Isdisco of the outdoor rink by Musikhuset is another event.
- **Prices:** `priceDKK` is what the page states, a person. "15 kr. pr. gang + almindelig entré" comes on top of the hall's own entrance, so `priceDKK` is null and `priceText` says it: say both. The outdoor rink's pages state no price: null is unknown, not free.
- `ageFrom` is only set where the page gives an age (15 for Spanien's weekly gus and yoga, 12 for the late disco).
- `time` is when the doors open for Spanien's yoga (they close 20 minutes later) and the start for the rest; null when the page has the day and not which hour.
- `undated` names the pages of events that give no day: their days are only in the ticket shop, computicket.dk, whose robots.txt keeps this CLI out. Tell the user that they exist, and to look there.
- **Cancelled** events are left out unless you pass `--include-cancelled`; `soldOut` is true only when the page says "udsolgt".
- `complete: false` means something may be missing: `unreadable` counts pages that could not be read, that write their day in a new way or that except days in words that are no dates, the `--limit` cut the list, or the period begins before today.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/vigirbyenpuls` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `vigirbyenpuls help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `vigirbyenpuls login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `vigirbyenpuls check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying a ticket: never. Give the user the `ticketUrl`, which the user opens.
- Opening hours, prices of an ordinary swim, courses and teams (babysvømning, aqua fitness), and a birthday or a hall to hire: not covered; they are on https://vigirbyenpuls.dk, which the user opens.
- Other saunagus in Aarhus: `yogo event list --city aarhus`, `bookspot event list --city aarhus`. Swimming halls in Copenhagen: `dgibyen event list`, `frederiksbergbadene event list`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying a ticket, signing up or sending anything to the halls is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying a ticket, signing up or sending anything to the halls is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying a ticket, signing up or sending anything to the halls is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying a ticket, signing up or sending anything to the halls is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- the site's robots.txt disallows it. The CLI never sends `/umbraco*`; the user does it on the site.
- the site's robots.txt disallows it. The CLI never sends `/config/*`; the user does it on the site.
- the site's robots.txt disallows it. The CLI never sends `/bin/*`; the user does it on the site.
- the site's robots.txt disallows it. The CLI never sends `/usercontrols/*`; the user does it on the site.
- the site's robots.txt disallows it. The CLI never sends `/aspnet_client/*`; the user does it on the site.
<!-- never:end -->
