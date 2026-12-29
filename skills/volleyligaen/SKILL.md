---
name: volleyligaen
description: "Use when the user asks for a volleyball match in Copenhagen or Aarhus, live top sport in a hall in the evening or at the weekend, or when Amager Volley (Sundbyhallen) or in Aarhus (`--city aarhus`) ASV Elite (men or women, Århus Gl. Stadionhal) plays at home in Volleyligaen, on a day, a weekend or in a period. Reads the match programme of Denmark's top volleyball league on volleyligaen.dk: opponent, start, hall and the match's page. Read only."
---
<!-- version: 0.79.0 -->

# volleyligaen

- `bin/volleyligaen` (`bin/volleyligaen.exe` on Windows) in this skill's folder is a CLI for https://volleyligaen.dk; below, `volleyligaen` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `volleyligaen event list` | `[--from <from>]` first date a match is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a match is on, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also matches called off (the site marks none, so this changes nothing)<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--limit <n>]` most matches to return (default 40) | Top volleyball in Copenhagen on a day or period, soonest first: the home matches of Amager Volley's men in Volleyligaen (Sundbyhal 1), play-offs included; or in Aarhus with --city (ASV Elite's men and women, Århus Gl. Stadionhal); with opponent, start, hall and address |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Volleyligaen** (https://volleyligaen.dk), the site of Denmark's top volleyball league. Name it when you present a row, and give the row's `url`, the match's own page. One run reads the men's and the women's programme, then the page of each home match in the period, a second apart.

- Only **home matches of a city's own clubs** are here: Amager Volley's men, and with `--city aarhus` ASV Elite's men and women, as `<home> – <away> (herrer)` or `(kvinder)`. Copenhagen has no club in the women's league. The season runs from October to spring; a club has two to four home matches a month. The lower divisions are not covered.
- **The hall:** `venue` and `address` are from the match's own page, since a match can be moved. A home match in a hall outside the city is left out; `elsewhere` names it (day and teams).
- **Prices:** the site gives none, and has no ticket shop, so `priceDKK`, `free` and `ticketUrl` are null: say that the price is not stated.
- `time` is when the match starts, `endTime` null: a match takes about two hours. A match whose day is not set yet has none on the site and is left out.
- **Called-off matches:** the site has no mark for one, so `cancelled` is always false and `--include-cancelled` changes nothing. A moved match gets its new day; the date in its `url` is the first one it had.
- `complete: false` means something may be missing: `unreadable` counts home matches whose day, page or hall could not be read, the `--limit` cut the list, or the period takes in today or earlier.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/volleyligaen` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `volleyligaen help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `volleyligaen login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `volleyligaen check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying tickets: the site sells none. Give the user the match's `url`.
- Other matches: basketball is `basketligaen event list`, handball `tophaandbold event list`, football at Parken `parken event list`; away matches, other clubs, results and tables are on https://volleyligaen.dk, which the user opens.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying tickets, signing up or sending anything to the league or a club is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to the league or a club is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to the league or a club is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to the league or a club is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
