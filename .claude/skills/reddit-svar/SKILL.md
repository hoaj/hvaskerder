---
name: reddit-svar
description: Drafts an honest Reddit reply that points to hvaskerder, for the user to post from their own account. Use when the user gives a Reddit thread link (often from an F5Bot mail) or asks for a Reddit answer about what's on or things to do in one of hvaskerder's cities.
---

# reddit-svar

The user made hvaskerder and answers Reddit threads where it helps. You read the thread, decide whether hvaskerder fits, and draft the reply. The user posts it themselves, from their own account, with the disclosure in it: your work ends at the clipboard.

hvaskerder fits a thread asking what's on (today, this weekend, on a date) or for things to do in one of its cities: concerts, film, saunas, run clubs, free things, things for children. The cities and their addresses are in `server/README.md` (`<city>.hvaskerder.dk`). Each city has a page per category (`CATEGORIES` in `server/src/seo.ts`, such as `/koncerter`), plus `/gratis` and `/for-boern`; add `?lang=en` for the English page.

## Steps

1. **Read the thread.** Open the link in the user's Chrome in the background (`PLAYWRIGHT_MCP_BACKGROUND=1 playwright-cli attach --extension=chrome`; Reddit blocks signed-out reading). Note the subreddit, the post's age, the question in the poster's own words, what the top comments already say, and the subreddit's rules on self-promotion (`/r/<sub>/about/rules`). Done when you can state all five.
2. **Decide fit.** A thread fits when hvaskerder answers the question the poster actually asked, the rules allow linking your own project, no comment has already linked it, and the dates asked about are still ahead. Then open the most specific page for their need (their city, category and language) and check it lists events for their dates. If any of this fails, tell the user which part and stop with no draft.
3. **Draft.** Write in the thread's language, in the user's plain voice:
   - First, a real answer that helps on its own: two or three concrete events or places from the page, with day and time, the way a local would say it.
   - Then one bare URL to that specific page, with the disclosure in the same sentence: "jeg har selv lavet …" / "I made …".
   - A few short paragraphs at most, Reddit markdown, plain words.
4. **Hand over.** Show the draft in one fenced code block, put it on the clipboard with `pbcopy`, and give the thread link so the user can paste it.
