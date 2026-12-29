---
name: aeldresagen
description: "Use when the user asks what Ældre Sagen (DaneAge) holds for everyone in Copenhagen, Aarhus or Svendborg on a day, a week or in a period, or for a calm daytime activity for older people that needs no membership: talks (foredrag, temamøder), IT cafés and workshops, song afternoons, shared suppers, visits and weekly walks (gåture, stavgang) one just turns up to. Reads the local branches' activities on aeldresagen.dk: each with day, start, end, place, the price for who is no member, whether sign-up is over, and its text. Not the season's classes, clubs or members' meetings. Read only."
---
<!-- version: 0.78.0 -->

# aeldresagen

- `bin/aeldresagen` (`bin/aeldresagen.exe` on Windows) in this skill's folder is a CLI for https://www.aeldresagen.dk; below, `aeldresagen` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `aeldresagen event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--city <kbh\|aarhus\|svendborg>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--include-cancelled]` also what the page says is cancelled<br>`[--limit <n>]` most rows to return (default 40) | What the local branches of Ældre Sagen (DaneAge) hold in Copenhagen, Aarhus or Svendborg (--city) on a day or period, soonest first, of what is open to all, not to members only: talks, IT workshops and drop-in IT cafés, song afternoons, shared meals, tours, and the weekly walks one just turns up to; each with start, end, place, what one pays who is no member, and its text. Its teams, classes, clubs and packages for a season, its members' meetings and its coach trips are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Ældre Sagen** (https://www.aeldresagen.dk/lokalafdelinger). Name it when you present a row, and always give the row's `url`. One run is one request for each local branch of the city and one for each activity in the period, a second apart: seven weeks of Copenhagen take most of a minute.

- **What there is:** what a branch marks «For alle» and holds once, and the walks and IT cafés held every week that one just turns up to. Anyone may come, of any age and without being a member; most are in the daytime.
- `date`, `time` and `endTime` are Copenhagen time. For what is held every week the page names the next date and the rule («Alle uger»), and the rows after it are counted from them: the page says nothing of public holidays, so tell the user to check the page near one.
- **Prices:** `priceDKK` is what one pays who is no member, and `priceText` has the members' price too. `free` is true only where the page says so; null is an unknown price, not a free one (many walks and IT cafés name none).
- `ticketUrl` is the page where one signs up, and `soldOut` is true once nobody can sign up any more (the deadline is over, or every seat is taken). A walk or an IT café has no sign-up.
- `venue` and `address` are as the volunteers write them: a house with its street, a street alone, or only a meeting point («P-pladsen ved Stationsgade»). `branch` is the local branch.
- Phone numbers and e-mail addresses of the volunteers are taken out of `description` («[telefon]»); the page has them.
- **Left out:** what is for members only, or has a price for members alone; the season's classes and clubs (gymnastics, games, painting, languages), whose cards do not say which meets once; packages of talks; members' meetings; coach trips; and what is held outside the city.
- **Cancelled activities** are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- `complete: false` means something may be missing: `unreadable` counts activities whose card or page could not be read; the `--limit` or the time (200 seconds) cut the list; or the period takes in today or earlier (the list drops what is over).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/aeldresagen` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `aeldresagen help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `aeldresagen login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `aeldresagen check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Signing up, paying or becoming a member: never. Give the user the row's `url` (or `ticketUrl`), where they do it themselves.
- Classes, clubs and trips for members, and Ældre Sagen in other towns: the user finds them on https://www.aeldresagen.dk/lokalafdelinger.
- Advice, a visiting friend or other help from Ældre Sagen: that is on the site, not here.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Signing up, paying, joining or sending anything to Ældre Sagen is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Signing up, paying, joining or sending anything to Ældre Sagen is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Signing up, paying, joining or sending anything to Ældre Sagen is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Signing up, paying, joining or sending anything to Ældre Sagen is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- robots.txt closes the site's search. The CLI never sends `/soeg*`; the user does it on the site.
- robots.txt closes these pages. The CLI never sends `/*.aspx`; the user does it on the site.
- robots.txt closes these files. The CLI never sends `/*.ashx`; the user does it on the site.
<!-- never:end -->
