---
name: grandteatret
description: "Use when the user asks which films are on at Grand Teatret (the art-house cinema on Mikkel Bryggers Gade by the City Hall Square, Copenhagen), or when a film shows there, on a day or in the coming week. Reads the programme on grandteatret.dk: each showing with its time, film page and ticket link. Read only."
---
<!-- version: 0.76.1 -->

# grandteatret

- `bin/grandteatret` (`bin/grandteatret.exe` on Windows) in this skill's folder is a CLI for https://grandteatret.dk; below, `grandteatret` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `hvaskerder-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `grandteatret event list` | `[--from <from>]` first date of the showings, YYYY-MM-DD (default: today)<br>`[--to <to>]` last date of the showings, YYYY-MM-DD (default: the same as --from)<br>`[--query <query>]` words that must all be in the film's title (any case, accents ignored)<br>`[--include-cancelled]` also cancelled showings (the site marks none: a cancelled one is gone from the programme)<br>`[--limit <n>]` most showings to return (default 40) | The film showings at Grand Teatret, the art-house cinema on Mikkel Bryggers Gade by the City Hall Square in Copenhagen, on a day or period, soonest first: each showing with its time, the film's page and the ticket link, as far ahead as the cinema has put its programme (about ten days) |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the rows

- A row is one showing: `date` and `time` in Copenhagen's clock, `title` (the film), `url` (its page) and `ticketUrl` (ebillet.dk, the user buys there).
- The programme reaches about ten days ahead: a later date gives no rows, which means not yet published.
- No price: `priceText` and `free` are null, never say a showing is free.
- `complete: false` means something may be missing: the period takes in today or earlier, `unreadable` counts showings that could not be read, or `--limit` cut the list.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/grandteatret` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `grandteatret help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `hvaskerder-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `grandteatret login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `hvaskerder-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `hvaskerder-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `grandteatret check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Buying or reserving tickets: never. Give the user the `ticketUrl` or the `url`.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site. The CLI never sends `DELETE /*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site. The CLI never sends `POST /wp-json/*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site. The CLI never sends `POST /wp-comments-post.php*`; the user does it on the site.
- Buying or reserving tickets, signing up or sending anything to Grand Teatret is the user's own, on the site. The CLI never sends `/wp-admin/admin-post.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-admin/post.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/wp-login.php*`; the user does it on the site.
- The site's WordPress sign-in and admin are not for this CLI. The CLI never sends `/xmlrpc.php*`; the user does it on the site.
<!-- never:end -->
