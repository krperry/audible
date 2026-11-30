# Accessibility Review: `downloadAudibleLibrary.js`

> **Status:** All findings below have been fixed. This review describes
> the code before those fixes, so its line numbers (`:179` and so on) no
> longer match the current script.

## Summary

The script scrapes the user's Audible library and order history, then
downloads a TSV. The only UI it shows is a progress overlay
(`createDownloadHTML`, `downloadAudibleLibrary.js:232`) plus an `alert` when
something fails. That overlay is where most of the accessibility problems
are:

- A screen reader user hears nothing while the script runs, which can take
  30 minutes or more.
- Nothing tells them when it finishes. The overlay is removed the moment
  the file is saved.
- The white text on the bright green bar is very hard to read.
- There is no way to stop or hide the overlay.
- The overlay uses fixed pixel sizes, so it breaks when the page is zoomed
  or the window is resized.

Each issue below gives its severity, the WCAG 2.2 criterion it relates to,
and a fix. Fixed code for the overlay is at the end.

## Findings

### 1. Progress is never announced (High)

**WCAG 4.1.3 Status Messages**

`downloading_percentage_txt` is a plain `div`. Its `innerText` changes over
and over (`:179`, `:197`, `:206`, `:216`, `:251`, `:287`, `:291`), but it
has no live region role, so screen readers stay silent. A blind user who
starts the script gets no sign that anything is happening.

**Fix:** Make the text a live region with `role="status"` (which implies
`aria-live="polite"`). Make the bar a real `role="progressbar"` with
`aria-valuenow`, `aria-valuemin` and `aria-valuemax`. Don't announce every
title, because that would mean a new announcement every 1 to 2 seconds for
the whole run. Announce phase changes ("Retrieving titles", "Retrieving
details") and every 10% instead. The progressbar's value can still update
on every item, since screen readers only read it when the user asks.

### 2. Completion and the download are silent (High)

**WCAG 4.1.3 Status Messages, 3.3.1 Error Identification**

At `:218` to `:229` the text is set to "100% complete", the file download
starts, and the overlay is removed in the same tick. The live region is
gone before a screen reader can read it, and browsers often save files
without saying so. The user can't tell whether the export worked.

**Fix:** Keep the overlay up after the download. Announce something like
"Export complete. 412 titles saved to audible_export_1732900000000.tsv".
Add a **Close** button and move focus to it, so the user knows the job is
done and can dismiss the overlay.

### 3. Text contrast is far too low (High)

**WCAG 1.4.3 Contrast (Minimum)**

The text is `#fff`, and it sits on top of the bar, which alternates between
`#3de367` and `#07ba5b`:

| Foreground | Background | Ratio | Needed |
| --- | --- | --- | --- |
| `#fff` | `#3de367` | about 1.7:1 | 4.5:1 |
| `#fff` | `#07ba5b` | about 2.6:1 | 4.5:1 |
| `#fff` | `#121212` (track) | about 18:1 | 4.5:1 |

The text is a child of the bar (`perc.appendChild(txt)`, `:243`), so as the
bar grows the text moves from the dark track onto the light green. Part of
the sentence ends up readable and part of it doesn't.

**Fix:** Put the text in its own row above or below the bar, on the dark
background. If the text has to stay on top of the bar, use dark text
(`#121212` on `#3de367` is about 11:1).

### 4. The bar flashes between two greens (Medium)

**WCAG 1.4.1 Use of Color, 2.3.3 Animation from Interactions, 2.2.2 Pause,
Stop, Hide**

`:196`, `:215` and `:286` switch the bar between two greens on every item.
This doesn't count as flashing under the seizure rules, but it is motion
that can't be turned off. It distracts people with attention or vestibular
conditions and tells the user nothing. `transition: all 1s` (`:239`) adds
constant movement as well.

**Fix:** Use one bar color. Turn the transition off for users who prefer
reduced motion:

```css
@media (prefers-reduced-motion: reduce) {
  #downloading_percentage_bar { transition: none; }
}
```

The overlay is built from inline styles, so add a small `<style>` element
when the overlay is created, or check
`matchMedia('(prefers-reduced-motion: reduce)')` before setting
`transition`.

### 5. There is no way to stop, pause or hide it (Medium)

**WCAG 2.2.2 Pause, Stop, Hide, 2.1.1 Keyboard**

The overlay updates for well over 5 seconds and covers the top of the page
(`position: fixed; top: 100px`), and there is no control to stop or hide
it. To get rid of it the user has to reload the page, and then they lose
all progress.

**Fix:** Add a keyboard-reachable **Cancel** button. Have it set a flag
that the `for` loops in `loopThroughtAudibleLibrary`,
`enrichLibraryInformation` and `getAllOrders` check on each pass. Ideally
Cancel offers to download whatever has been collected so far. A
**Minimize** option (collapse to a small corner badge) would also help.

### 6. Fixed pixel sizes break with zoom and resizing (Medium)

**WCAG 1.4.4 Resize Text, 1.4.10 Reflow, 1.4.12 Text Spacing**

- `download_bar_width` is measured once in pixels (`:93`). Resizing or
  zooming the window afterward doesn't change it.
- The bar has `height: 50px` (`:239`) and the text is floated inside it.
  At 200% zoom, or once the text wraps (the
  `"<author> - 45% complete -- approx 12 minutes remaining"` string at
  `:216` is long), the text spills out of the 50px box onto the page
  behind it.
- The text box has `width: download_bar_width-50` px, so it can't reflow
  on narrow screens.

**Fix:** Size with relative units, for example `width: min(80vw, 40rem)`,
`left: 50%; transform: translateX(-50%)`, `padding: 1em`, and no fixed
height. Set the bar's width with `%`, not pixels.

### 7. The error handling is misleading (Medium)

**WCAG 3.3.1 Error Identification, 3.2.5 Change on Request**

- The `catch` at `:301` turns every error into "please log in" and then
  leaves the page (`window.open(..., '_self')`). A network error or a
  change to Audible's markup sends the user to a login page with no
  explanation.
- `enrichLibraryInformation(order_information)` (`:299`) isn't `await`ed,
  so errors in the longest phase skip the `catch` completely. The overlay
  freezes at some percentage with no message.

**Fix:** `await` the call. Check for an actual logged-out state (for
example, a redirect to the sign-in page or a missing library table), and
in any other case show the real error in the live region. Ask before
leaving the page: "You appear to be signed out. Open the sign-in page?"
with buttons, rather than going straight to `alert` and navigating.

### 8. The status text is in an awkward order and has errors (Low)

**WCAG 3.1.5 Reading Level, 2.4.6 Headings and Labels**

- `:216` reads the author's name first. A screen reader user who checks
  progress has to sit through "Brandon Sanderson, dash" before hearing the
  percentage. Put the progress first: "45% complete, about 12 minutes
  left. Now: *Title* by Author."
- The `--` and ` - ` separators get read aloud or produce odd pauses. Use
  commas or full stops.
- `:291` uses `years_loop[i]` where it should use `years_loop[y]`, so the
  status names the wrong year. When the text is all a user has to go on,
  this is an accessibility bug as well as a logic bug.
- Typos that get spoken: "addtional" (`:206`), and lowercase
  "initiating download..." (`:244`).
- Name the overlay so users know what it is, for example
  `role="region" aria-label="Audible library export"` with a visible
  heading.

### 9. The exported TSV is harder to read than it needs to be (Low)

The TSV is what the user actually keeps, and many screen reader users read
it in Excel or a text editor.

- Summaries have line breaks replaced with a literal `<br>` (`:131`,
  `:132`, `:152`). Screen readers say "less than b r greater than". Use a
  plain space or ` / `.
- `tsvReady` (`:35`) replaces newlines with `↵`, which can be spoken as
  "downwards arrow with corner leftwards". Use a space.
- Column headers are snake_case keys (`duration_minutes`,
  `audible_oginal`, which is also misspelled). Readable headers such as
  "Duration (minutes)" and "Audible Original" work better in a spreadsheet
  with a screen reader.
- Dates come out as `2023 Jan 5`. ISO `2023-01-05` sorts correctly and
  reads clearly.
- Rows are joined with a bare `\r` (`:62`). Some editors and assistive
  tools treat the whole file as one line. Use `\r\n`.
- Add a UTF-8 BOM (`'﻿' + data`) so Excel shows accented names
  correctly and doesn't hand screen readers mangled text.

### 10. Smaller issues (Low)

- `z-index: new Date().getTime()` (`:236`) is far above the 32-bit maximum,
  so browsers clamp it. Use `2147483647` so the overlay reliably stays on
  top and above any modal that would trap focus.
- The overlay doesn't set `font-size` or `font-family`, so it takes on
  whatever the page uses at that point. Set `font: 1rem/1.4 system-ui`
  so it respects the user's own text size.
- `console.log` is the only output for some steps (`:110`, `:212`,
  `:220`). Anything the user needs to know should go to the live region.

## Suggested overlay rewrite

This replaces `createDownloadHTML` and the scattered `gi(...).style` and
`innerText` calls with one helper that covers findings 1 to 6.

```js
const exportUI = (() => {
  let root, bar, text, live, cancelBtn, closeBtn;
  let lastAnnounced = -1;
  let cancelled = false;
  const reduceMotion =
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  function create() {
    document.getElementById('downloading_notifier')?.remove();
    root = document.createElement('section');
    root.id = 'downloading_notifier';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-labelledby', 'dl_heading');
    root.style.cssText = `
      position: fixed; top: 1rem; left: 50%;
      transform: translateX(-50%);
      width: min(90vw, 40rem); z-index: 2147483647;
      background: #121212; color: #fff;
      border: 2px solid #3de367; border-radius: .25rem;
      padding: 1rem; font: 1rem/1.4 system-ui, sans-serif;`;

    root.innerHTML = `
      <h2 id="dl_heading" style="margin:0 0 .5rem;font-size:1.125rem">
        Audible library export
      </h2>
      <p id="dl_text" style="margin:0 0 .5rem"></p>
      <div id="dl_track" role="progressbar" aria-labelledby="dl_heading"
           aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"
           style="height:.75rem;background:#333;border-radius:.25rem">
        <div id="dl_bar" style="height:100%;width:0;background:#3de367;
             border-radius:.25rem"></div>
      </div>
      <p id="dl_live" role="status" class="sr-only"
         style="position:absolute;width:1px;height:1px;overflow:hidden;
                clip:rect(0 0 0 0);white-space:nowrap"></p>
      <div style="margin-top:.75rem;display:flex;gap:.5rem">
        <button id="dl_cancel" type="button">Cancel</button>
        <button id="dl_close" type="button" hidden>Close</button>
      </div>`;
    document.body.appendChild(root);

    bar = root.querySelector('#dl_bar');
    text = root.querySelector('#dl_text');
    live = root.querySelector('#dl_live');
    cancelBtn = root.querySelector('#dl_cancel');
    closeBtn = root.querySelector('#dl_close');
    if (!reduceMotion) bar.style.transition = 'width .4s';

    cancelBtn.addEventListener('click', () => {
      cancelled = true;
      announce('Cancelling export…', true);
    });
    closeBtn.addEventListener('click', () => root.remove());
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !closeBtn.hidden) root.remove();
    });
  }

  function announce(msg, force = false) {
    text.textContent = msg;
    if (force) live.textContent = msg;
  }

  // phase: short label; done/total: counts; detail: optional extra text
  function progress(phase, done, total, detail = '') {
    const pct = total ? Math.floor((done / total) * 100) : 0;
    bar.style.width = pct + '%';
    root.querySelector('#dl_track').setAttribute('aria-valuenow', pct);
    const msg = `${phase}: ${pct}% complete.` +
      (detail ? ` ${detail}` : '');
    text.textContent = msg;
    // Speak only every 10% so screen readers aren't flooded.
    const step = Math.floor(pct / 10);
    if (step !== lastAnnounced) {
      lastAnnounced = step;
      live.textContent = msg;
    }
  }

  function finish(msg) {
    bar.style.width = '100%';
    root.querySelector('#dl_track').setAttribute('aria-valuenow', 100);
    announce(msg, true);
    cancelBtn.hidden = true;
    closeBtn.hidden = false;
    closeBtn.focus();
  }

  function fail(msg) {
    announce(`Export failed. ${msg}`, true);
    cancelBtn.hidden = true;
    closeBtn.hidden = false;
    closeBtn.focus();
  }

  return {
    create, announce, progress, finish, fail,
    get cancelled() { return cancelled; },
  };
})();
```

Example use inside `enrichLibraryInformation`:

```js
for (let i = 0; i < total_results; i++) {
  if (exportUI.cancelled) break;
  const details = await getBookDetails(library[i].url);
  const merge = cleanObject({ ...library[i], ...details });
  contain_arr.push(merge);
  await delay(rando(1111) + 1111);
  const minsLeft = Math.round(((total_results - i) * 1.9) / 60);
  exportUI.progress(
    'Retrieving book details', i + 1, total_results,
    `About ${minsLeft} minutes left. Now: ${merge.title}.`
  );
}
// ...build and download the file...
exportUI.finish(
  `Export complete. ${merged_with_orders.length} titles saved to ` +
  `${filename}.`
);
```

And at the top level:

```js
try {
  exportUI.create();
  const orders = await getAllOrders();
  await enrichLibraryInformation(orders);
} catch (err) {
  console.error(err);
  exportUI.fail(
    err.signedOut
      ? 'You appear to be signed out of Audible. Sign in and run it again.'
      : `Something went wrong: ${err.message}`
  );
}
```

## Priority order

1. Add the live region and progressbar roles (finding 1).
2. Announce completion and keep the overlay up with a Close button
   (finding 2).
3. Move the text off the green bar to fix contrast (finding 3).
4. `await` `enrichLibraryInformation` and show real errors (finding 7).
5. Add Cancel (finding 5).
6. Switch to relative sizing, one bar color, and reduced motion (findings 4
   and 6).
7. Fix the status text order and wording, and the `years_loop[i]` bug
   (finding 8).
8. Clean up the TSV output (finding 9).

## How to test

- **NVDA + Firefox or Chrome, or Narrator + Edge** on Windows: start the
  script and check that phase changes and 10% steps are spoken, and that
  the completion message is read and focus lands on Close.
- **Keyboard only:** Tab to Cancel and Close, Escape dismisses the overlay
  when it's finished, and focus is never trapped.
- **400% browser zoom** at 1280px wide: the overlay text wraps inside the
  box without overlapping the page.
- **Windows High Contrast / forced colors:** the bar is still visible. Add
  `forced-color-adjust: none` to the bar, or give it a border, so it
  doesn't disappear.
- **Reduce motion** turned on in Windows: the bar width changes without
  animating.
- Open the TSV in Excel with a screen reader and check that headers and
  summaries read cleanly.
