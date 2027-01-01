---
name: cinemateket
description: "Use when the user asks what runs at Cinemateket, the Danish Film Institute's cinema in Gothersgade in central Copenhagen, on a day, a weekend or in a period: film classics and series, BørneBiffen and family films for children, talks, introductions and listening evenings in Asta Bar. Reads the cinema's whole programme, months ahead, with each showing's start, end and ticket link. Read only."
---
<!-- version: 0.80.2 -->

# cinemateket

- `bin/cinemateket` (`bin/cinemateket.exe` on Windows) in this skill's folder is a CLI for https://data.dfi.dk; below, `cinemateket` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `cinemateket event list` | `[--from <from>]` first date of the showings, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date of the showings, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title or the series (any case, accents ignored)<br>`[--include-cancelled]` also cancelled showings (the programme marks none: a cancelled one is gone from it)<br>`[--limit <n>]` most showings to return (default 40) | The showings at Cinemateket, the Danish Film Institute's cinema in Gothersgade in central Copenhagen, on a day or period, soonest first: film classics and series, BørneBiffen and family films for children, talks, introductions and listening evenings in Asta Bar, each with its start, end, series, the event's page and the ticket link |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

- A row is one showing: `date`, `time` and `endTime` in Copenhagen's clock (the end from its length, after midnight too), `title`, `url` (the event's page on dfi.dk) and `ticketUrl` (ebillet.dk, where the user buys the ticket).
- `series` names the series it is part of (`Børnebiffen`, `Klassikere`, `Musik i Mørket` …); `description` is the event's subtitle and text. `film` is false for a showing with no film (a listening evening, a talk).
- No price: the programme gives none (members of Cinemateket get a discount). `priceText` and `free` are null, never say a showing is free.
- The programme reaches months ahead.
- `complete: false` means something may be missing: the period takes in today or earlier (a showing that has begun may be gone), `unreadable` counts showings in the period that could not be read, or `--limit` cut the list.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/cinemateket` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `cinemateket help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `cinemateket login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `cinemateket check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying tickets: never. Give the user the row's `ticketUrl` or `url`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying tickets, becoming a member or sending anything to Cinemateket is the user's own, on dfi.dk. The CLI never sends `POST /*`; the user does it on the site.
- Buying tickets, becoming a member or sending anything to Cinemateket is the user's own, on dfi.dk. The CLI never sends `PUT /*`; the user does it on the site.
- Buying tickets, becoming a member or sending anything to Cinemateket is the user's own, on dfi.dk. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying tickets, becoming a member or sending anything to Cinemateket is the user's own, on dfi.dk. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
