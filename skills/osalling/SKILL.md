---
name: osalling
description: "Use when the user asks what is on at Øsal Ling, the Buddhist centre at Fredensgade 39C in Aarhus, on a day, a week or in a period, or for meditation, mindfulness or Buddhist teaching in Aarhus one can just turn up to: silent meditation every Monday evening, the open temple and book café on Fridays, talks, days of teaching and silent days. Reads the centre's half-year programme, a PDF linked from osalling.dk: each with day, start, end and name. Read only."
---
<!-- version: 0.75.0 -->

# osalling

- `bin/osalling` (`bin/osalling.exe` on Windows) in this skill's folder is a CLI for https://www.osalling.dk; below, `osalling` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `osalling event list` | `[--from <from>]` first date, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date, YYYY-MM-DD (default: the same as --from)<br>`[--include-cancelled]` also what the programme marks as cancelled<br>`[--limit <n>]` most rows to return (default 40) | What the Buddhist centre Øsal Ling at Fredensgade 39C in Aarhus holds for everyone on a day or period, soonest first, from its half-year programme: Monday meditation, the open temple and book café on Fridays, evenings and days of teaching, talks on film and silent days, each with start and end; its festivals, its general meeting and the recovery fellowship that meets there are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Øsal Ling** (https://www.osalling.dk/dagskalender). Name it when you present a row, and give the row's `url`. One run is one request for that page, one for the programme (the site hands it over from its host for files) and one for the page of each weekly evening in the period.

- **What there is:** the programme of a half-year, a calendar of one page: Monday meditation (three times 20 minutes in silence, with somebody there to answer questions), the open temple and book café on Friday afternoons, and an evening or a day with a teacher now and then. «Alle er velkomne i Øsal Ling», and nobody signs up. The programme is marked as provisional: tell the user to look at it before they go.
- `date`, `time` and `endTime` are Copenhagen time. The programme's own hours go before the ones on the weekly evenings' pages.
- `title` is all that the programme says of an evening. `description`, `priceDKK` and `priceText` are from the weekly evenings' own pages, and null on the rest: null is an unknown price, not a free one. The talks and days of teaching cost something, which only a poster on the site says: send the user there.
- **Left out:** the religious festivals (Losar, Vesak), the centre's general meeting, and Recovery Dharma, a fellowship for people recovering from an addiction that meets there on Thursdays. What the centre has only on its front page (the ear acupuncture on Wednesdays) is not in the programme, so not here.
- `complete: false` means something may be missing: the period begins before today or runs past the half-year of the programme, `unreadable` counts lines whose hours could not be read, or the `--limit` cut the list.
- Every day of the calendar is checked against its weekday. When one does not fit, nothing in the file is trusted and the command ends in Drift.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/osalling` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `osalling help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `osalling login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `osalling check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Yoga, sound baths and other calm evenings in Aarhus: `kultunaut event list --city aarhus` and `faellesskabetshus event list`.
- Becoming a supporting member or booking a room: the user does it on https://www.osalling.dk.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Signing up, paying, donating or writing to Øsal Ling is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Signing up, paying, donating or writing to Øsal Ling is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Signing up, paying, donating or writing to Øsal Ling is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Signing up, paying, donating or writing to Øsal Ling is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- robots.txt closes the site's API. The CLI never sends `/api/*`; the user does it on the site.
- The site's back end is not for this CLI. The CLI never sends `/config*`; the user does it on the site.
- robots.txt closes the site's search. The CLI never sends `/search*`; the user does it on the site.
- robots.txt closes the accounts. The CLI never sends `/account*`; the user does it on the site.
<!-- never:end -->
