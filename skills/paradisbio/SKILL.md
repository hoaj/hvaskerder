---
name: paradisbio
description: "Use when the user asks what runs at the cinema Park Bio in Copenhagen (Østerbrogade 79, Østerbro) on a day, a weekend or in a period: art-house and new films, classics, previews (forpremiere), children's films, Børnebiffen for 3-6 year olds on Saturday mornings; every showing that anyone can buy a ticket to. Or, with `--city aarhus`, for a special film evening at the cinema Øst for Paradis (Paradisgade 9C, Aarhus C): a premiere or a preview (forpremiere) with a drink, a film with an introduction (oplæg) or the director, a film from Cinemateket, Opera i Paradis, a Tænkepauser lecture, an author talk (forfattertalk), Filosofiske Filmdage, Grøn Bio, Pitchblack Playback (albums played in the dark) or a free film for children. Reads Park Bio's programme on parkbio.dk and Øst for Paradis's events page on paradisbio.dk (not its ordinary film programme): each showing's date, start, text and ticket link. Read only."
---
<!-- version: 0.77.0 -->

# paradisbio

- `bin/paradisbio` (`bin/paradisbio.exe` on Windows) in this skill's folder is a CLI for https://www.paradisbio.dk and https://www.parkbio.dk; below, `paradisbio` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `paradisbio event list` | `[--from <from>]` first date an event is on, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date an event is on, YYYY-MM-DD (default: the same as --from)<br>`[--city <kbh\|aarhus>]` the city, by its word in <city>.hvaskerder.dk (default kbh: Københavns and Frederiksberg Kommune)<br>`[--include-cancelled]` also those the page marks as cancelled or postponed<br>`[--limit <n>]` most events to return (default 40) | The showings of the cinema Park Bio in Copenhagen (Østerbrogade 79, Østerbro) on a day or period, soonest first: its whole programme that anyone can buy a ticket to, children's films, classics and previews too, each showing with its date, start, line of text and ticket link; or with --city aarhus the events page of the cinema Øst for Paradis (Paradisgade 9C, Aarhus C): premieres and previews with a drink, films with a talk or the director, Cinemateket's films, opera on the screen, Tænkepauser lectures, author talks, albums played in the dark and free films for children; `special` is false for a film with nothing beside it |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

Source: **Park Bio** (https://www.parkbio.dk), or with `--city aarhus` **Øst for Paradis** (https://www.paradisbio.dk/cms_page_291). Name it when you present a row, and give the row's `url`. A run for Park Bio loads one page for each day of the period that has a showing, one a second: ask for the days the user needs. A run for Øst for Paradis is one load of its events page.

**Park Bio**

- **The rows are the whole programme**, ordinary films too: one to five showings a day, the ordinary ones some two weeks ahead, the special ones a month or two.
- `group` is the cinema's own filter: `Børnefilm`, or `Børnebiffen (3-6 år)` (short films for small children, about 40 minutes); null for the rest. It is a guide, not an age limit.
- `category` is the word on the button: `Klassiker`, `Forpremiere`, `Begynder-bio` (a first visit to the cinema, without commercials), `Filmklubben Oluf` (a children's film club; anyone can buy a ticket to the showings in the rows).
- **Left out:** schools' showings (`Skolevisning`), what is only for members, a film club's showing unless its text says that anyone can buy a ticket, and what the cinema has closed the sale of, as it does once a showing has begun.
- `special` is as below, but says little here: a film alone is in the rows as well.
- "Dk tale" in a title is a film with Danish voices, "Dk undertekster" a Danish film with Danish subtitles.

**Øst for Paradis**

- `special` is true for an evening with something beside the film, by the cinema's own words (a talk, the director, a glass of wine, a book with the ticket), and for what is no film: a Tænkepauser lecture, an author talk, Pitchblack Playback. It is also true for a free film. It is false for a film alone: most of Cinemateket's, a preview with nothing extra, «Helaftensfilm» (a long film). Offer those only to a user who asks for a film.
- **The page is not the film programme.** What runs on an ordinary day is not in the rows.
- `group` is always null.
- `category` is the cinema's word on the button: `Forpremiere` (a preview before the film opens), `Premiere`, `Slow Sunday`, `GRØN BIO`, `FILOSOFISKE FILMDAGE`, `OPERA I PARADIS`. `Cinemateket` is a film from Cinemateket with no other word. Null when the page has none, or only «Event» or the title again.

**Both**

- `description` is the cinema's one line on what the evening is; often null. The film itself is described on its page (`url`).
- **Each showing is a row**: two starts of a film on a day are two rows. `date` and `time` are Copenhagen time; the page gives no end, so `endTime` is always null.
- **Prices:** the page names none, so `priceDKK`, `free` and `priceText` are null: unknown, never "free". The ticket shop shows the price. `free` is true (with `priceDKK` 0) only when the title or the button says «Gratis», and `priceDKK` is an amount only when the button does («Kun 40 kr.»).
- `soldOut` is true, and `cancelled` too, only when the page's words say so; null is unknown, and the ticket shop knows. Cancelled and postponed events are left out unless you pass `--include-cancelled`.
- `complete: false` means something may be missing: `unreadable` counts films in the period (or with no readable date) that could not be read, the `--limit` cut the list, the page has nothing at all, or the period takes in today or earlier (the pages are of upcoming showings, and drop tonight's once it has begun).

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/paradisbio` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `paradisbio help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `paradisbio login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `paradisbio check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying tickets: never. Give the user the row's `ticketUrl` (the cinema's own shop), which the user opens; never fetch it.
- What films run at Øst for Paradis on an ordinary day: give https://www.paradisbio.dk for its programme.
- Other cinemas in Copenhagen: use `grandteatret event list`, `gloria event list`, or `empirebio event list` for special evenings. Anything else in Aarhus: use `kultunaut event list --city aarhus`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying tickets, signing up or sending anything to Øst for Paradis or Park Bio is the user's own, on the site. The CLI never sends `POST /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to Øst for Paradis or Park Bio is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to Øst for Paradis or Park Bio is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to Øst for Paradis or Park Bio is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- Buying tickets, signing up or sending anything to Øst for Paradis or Park Bio is the user's own, on the site. The CLI never sends `/order_movie_ticket*`; the user does it on the site.
<!-- never:end -->
