---
name: vestervovvov
description: "Use when the user asks what runs at Vester Vov Vov, the café cinema on Absalonsgade in Vesterbro, Copenhagen, on a day, a weekend or in a period: art-house and Danish films, many with English subtitles, children's films on Saturdays and special screenings. Reads the cinema's own programme from its ticket app, with each showing's time and price. Read only."
---
<!-- version: 0.79.0 -->

# vestervovvov

- `bin/vestervovvov` (`bin/vestervovvov.exe` on Windows) in this skill's folder is a CLI for https://billet.vestervovvov.dk; below, `vestervovvov` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `vestervovvov event list` | `[--from <from>]` first date of the showings, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date of the showings, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the film's title (any case, accents ignored)<br>`[--include-cancelled]` also cancelled showings (the programme marks none: a cancelled one is gone from it)<br>`[--limit <n>]` most showings to return (default 40) | The film showings at Vester Vov Vov, the café cinema on Absalonsgade in Vesterbro, Copenhagen, on a day or period, soonest first: art-house and Danish films (many with English subtitles), children's films on Saturdays and special screenings, each with its time, price and the film's page |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

- A row is one showing: `date` and `time` in Copenhagen's clock, `title` (the film), `url` (the film's page on vestervovvov.dk, where the user buys the ticket). `endTime` is always null.
- `description` is the film's text from the programme; it begins with "English subtitles." when the showing has them.
- **Prices:** `priceDKK` when the showing has one price, else `priceMinDKK` and `priceMaxDKK` (a child's ticket is cheaper); `priceText` as written, `75 kr.` or `75-110 kr.`. Null when the programme gives none, never say free then.
- `soldOut` is true when the showing has no free seats left.
- The programme comes out about a week at a time, so days further ahead are often still empty.
- `complete: false` means something may be missing: the period takes in today or earlier (a showing that has begun may be gone), `unreadable` counts showings that could not be read, or `--limit` cut the list.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/vestervovvov` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `vestervovvov help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `vestervovvov login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `vestervovvov check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying or reserving tickets: never. Give the user the row's `url`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `/systemnative/ticketgate.asmx*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `/systemnative/customer.asmx*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `/dibs/*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Vester Vov Vov is the user's own, on the site. The CLI never sends `/altapay-betaling-multi/*`; the user does it on the site.
<!-- never:end -->
