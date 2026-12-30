# Company Search (prototype)

A single page that searches 600 **made-up** Indian companies by current name,
old name or company number. Everything runs in the browser: no backend, no
database, no login and no AI service.

## How it works

1. **Data.** The page downloads `public/data/companies.csv` and reads every row
   as it is. Nothing is invented, corrected or filled in. If the download
   fails, the page shows a message with a "Try again" button.
2. **Index.** Each name and old name is split into words. "Pvt", "Private",
   "Ltd" and "Limited" are set aside, so the way the legal form is written does
   not matter. The index also counts how many companies share a name and
   whether an old name is used by another company today.
3. **Name search.** Every word typed must be found in the same name (or the
   same old name). A word can match in three ways, which decide the order:
   - **Exact** – the typed words are the whole name.
   - **Partial** – the name contains the words, or words that start with them.
   - **Close spelling** – a word is one typo away (4–7 letters) or two typos
     away (8+ letters). Swapped neighbouring letters count as one typo. Words
     of 1–3 letters must be spelled correctly.

   Joined and split words are handled by also trying the query with two
   neighbouring words glued together ("lotus field" → "lotusfield") and by
   comparing against two neighbouring name words glued together
   ("lotusfieldtrading"). Within a group, current names come before old names.
4. **Number search.** Text made only of letters and digits that contains a
   digit is treated as a company number (spaces and hyphens are ignored).
   The full 21-character number or exactly its last six digits is an exact
   match. One wrong digit in the last six, up to two wrong characters in the
   full number, or a piece of seven or more characters is shown as **close,
   not exact**, with a clear warning.
5. **Filters.** State and status narrow the results. The page reports how many
   matches the filters hide and offers to remove them.

The search text and filters are kept in the page address, so a search can be
bookmarked or shared.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/search/` | Search logic only, no interface code: CSV reading, word splitting, edit distance, ranking, number and capital formatting |
| `src/hooks/use-companies.ts` | Downloads the CSV and builds the index |
| `src/routes/index.tsx`, `src/components/company-search/` | The interface |
| `src/test/search.test.ts` | Tests: spelling mistakes, joined/split words, Pvt Ltd, old names, numbers, no-match, filters |

Run the tests with `bun run test`, and the page with `bun run dev`.

## Limits

- The data is fictional. This is a prototype, not a legal or official source.
- Spelling tolerance is by letters, not by sound: "Kaveria" finds "Kaveriya",
  but a name spelled very differently from how it sounds will not be found.
- A close spelling can occasionally be a different real word (for example
  "goods" is one letter from "foods"). Such results are always labelled
  "Close spelling" and listed last.
- All typed words must appear in one name; there is no "any of these words"
  search, and no search by state, date or capital from the search box.
- Only neighbouring pairs of words are joined or split, not three or more.
- "Same name" means the same words including Private/Limited. "Abc Limited"
  and "Abc Private Limited" are treated as different names.
  Names that differ only by brackets, such as "Abc (India) Limited" and
  "Abc India Limited", are searched as the same but the warning says "almost
  the same name".
- Private or public is read from the company number (PTC / PLC), falling back
  to the name.
- Built for hundreds or a few thousand rows. A much larger file would need a
  proper index instead of checking every company on each keystroke.
- The search box accepts up to 200 characters and uses the first 12 words.
