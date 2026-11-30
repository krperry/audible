# Audible Library Export

`downloadAudibleLibrary.js` exports your Audible library to a
tab-separated (TSV) file that opens in Excel, Google Sheets or any text
editor. It runs in your own browser while you are signed in to Audible.
It talks only to Audible and sends your data nowhere else.

## How to run it

1. Sign in to Audible in your browser and open your library page.
2. Open the browser's developer console:
   - Chrome or Edge: Ctrl+Shift+J (Cmd+Option+J on a Mac)
   - Firefox: Ctrl+Shift+K (Cmd+Option+K on a Mac)
3. Paste the whole contents of `downloadAudibleLibrary.js` into the
   console and press Enter. If the browser warns about pasting code,
   follow its instructions (for example, type `allow pasting`) and paste
   again.
4. Leave the tab open until the export finishes. The file is saved to
   your downloads folder as `audible_export_<number>.tsv`.

## How long it takes

The script first reads your purchase history, then your library, then
each title's details page. It pauses between requests so Audible doesn't
block it, so the details step takes about 2 seconds per title: about
3 minutes for 100 titles, or 30 minutes for 1,000.

## Progress and controls

A progress panel appears at the top of the page. It works with screen
readers and the keyboard:

- Phase changes and every 10% of progress are announced, with an
  estimate of the time left.
- **Cancel export** stops after the current step and offers to download
  whatever has been collected so far.
- When the export finishes, the result is announced and focus moves to
  **Close**. Escape also closes the panel.
- If you are signed out, the panel says so and offers to open the
  sign-in page. It doesn't leave the page on its own.

## What the file contains

One row per title, with columns such as Title, Author, Narrator, Series,
Book Number, Categories, Duration (minutes), Language, Release Date,
Publisher, Publisher Summary, Rating, Number of Ratings and Purchase
Date. Dates use the `YYYY-MM-DD` format. The file is UTF-8 with a byte
order mark, so Excel shows accented names correctly.

If some details pages can't be loaded, those titles still appear with
their basic information, and the final message says how many.

## Other Audible sites

The script uses whichever Audible site you run it on (audible.co.uk,
audible.de and so on). It has only been tested on audible.com. Other
sites may use different page layouts or date formats, which can leave
some columns blank.

## Accessibility review

[accessible_review.md](accessible_review.md) covers the accessibility
problems found in the original script and how each one was fixed.
