---
name: folkeuni
description: "Use when the user asks for a talk or a lecture (foredrag, forelæsning) in Copenhagen or Aarhus, or what Folkeuniversitetet has on a day, a week or in a period in Emdrup (Campus Emdrup, CBS) or Aarhus (the university, Vor Frue Kirkes sognegård), or at its festival Århundredets Festival in March: history, philosophy, literature, art, music, psychology, health, science and society. Reads the programme on fuau.dk: each lecture that is held once, with day, start, end, hall, price, whether it is full, and its text. Not courses of several meetings. Read only."
---
<!-- version: 0.75.0 -->

# folkeuni

- `bin/folkeuni` (`bin/folkeuni.exe` on Windows) in this skill's folder is a CLI for https://fuau.dk; below, `folkeuni` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `folkeuni event list` | `[--from <from>]` first date a lecture is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date a lecture is on, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the title, the subject or the first lines of the text (any case, accents ignored)<br>`[--include-cancelled]` also lectures the site marks as cancelled<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--limit <n>]` most lectures to return (default 40) | The single lectures of Folkeuniversitetet in Copenhagen (Campus Emdrup, CBS and a few other places), or in Aarhus with --city, on a day or period, soonest first: an evening or a day on history, philosophy, literature, art, psychology, society or science, and in March its festival Århundredets Festival (Aarhus), each with start, end, hall, price, whether it is full, and its text; open to everyone; no courses of several meetings and no livestreams |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Folkeuniversitetet** (https://fuau.dk/aarhus/program/, https://fuau.dk/emdrup/program/). Name it when you present a row, and always give the row's `url`. One run is one request for the programme and one for each lecture in the period, which alone tells the hall: a fortnight in March may take over a minute, so narrow a wide period with `--query`.

- **What there is:** an evening of two hours or a day of four to six, held once; anyone can sign up for one of them. Most are from January to May and from September to December, with a few city walks and museum tours among them. Århundredets Festival, in Aarhus in March, adds talks at Godsbanen and Dokk1, concerts, films, and tastings in bars.
- `date`, `time` and `endTime` are Copenhagen time.
- `venue` is the house with the room: «Aarhus Universitet, bygning 1530, lokale G122». Tell the user the room; «lokale oplyses på stedet» means that it is on a sign there. What is held outside the city's municipality is left out.
- **Prices:** `priceDKK` is the price for everyone, and `priceText` also what students pay, or the site's own words («75 kr. inkl. bolle, kaffe og the»). `free` is true only at 0 kr.; many of the free ones still ask one to sign up, which `priceText` then says.
- `soldOut` is true when no seat is left (the site then has a waiting list), and null otherwise.
- `url` is the lecture's own page, where one signs up. `ticketUrl` is another seller's page (Musikhuset, Øst for Paradis), and null when Folkeuniversitetet sells it itself.
- `category` is the site's subject, and `description` begins with its word for what it is («Forelæsning», «Dagshold») and then the lecture's text, with who speaks.
- A day at 1,600 kr. at Moesgaard is for people at work (leadership, communication); the site does not say so in a field, so read `description`.
- **Cancelled lectures** are left out unless you pass `--include-cancelled`; then `cancelled` is true on them.
- Courses of several meetings, weekends of two days and livestreams (Teams, YouTube) are left out.
- `complete: false` means something may be missing: `unreadable` counts lectures that could not be read or name no place; the `--limit` or the time (200 seconds) cut the list; the programme is empty; or the period takes in today or earlier (the programme may drop today's once it is over).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/folkeuni` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `folkeuni help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `folkeuni login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `folkeuni check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Signing up or paying: never. Give the user the row's `url` (or `ticketUrl`), where they do it themselves.
- Folkeuniversitetet in Svendborg: use `svendborgfolkeuni event list`. The one at Københavns Universitet (fukbh.dk) and those of other towns have sites of their own, which this CLI does not read; `kulturkbh event list` has a few of Copenhagen's.
- A course of several meetings: the user finds it on https://fuau.dk.
- Workshops and tours of an evening school: use `aof event list`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/cart*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/orders*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/customer*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/contract*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/donations*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/mailchimp*`; the user does it on the site.
- Signing up, paying, donating or sending anything to Folkeuniversitetet is the user's own, on the site. The CLI never sends `POST /api/questionnaires*`; the user does it on the site.
- The site's back end is not for this CLI. The CLI never sends `/umbraco*`; the user does it on the site.
<!-- never:end -->
