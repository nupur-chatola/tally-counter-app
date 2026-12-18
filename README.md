# Tally

A tiny one-page counter and note pad. No build step, no dependencies, no account — just open `index.html` in a browser.

## What it does

- **Count** with the big `+` and `−` buttons, or press `+` / `−` (or `↑` / `↓`) anywhere outside the note.
- **Reset** clears the count, with a brief **Undo** in case of a slip.
- **Write a note**; it saves automatically to `localStorage` as you type (up to 500 characters).
- **Copy summary** puts the date, count, and note on your clipboard as plain text.
- Your count and note stay on your device and are there when you come back.

## Run it

Double-click `index.html`, or serve the folder locally:

```powershell
python -m http.server 8000 --directory tally
```

Then visit `http://localhost:8000`.

## Files

```
tally/
├── index.html          markup
├── styles.css          layout, theme, motion, responsive rules
├── app.js              counter, note saving, undo, copy summary
├── README.md
└── assets/
    ├── favicon.svg
    └── fonts/
        ├── dm-sans-latin.woff2
        ├── fraunces-latin.woff2
        └── OFL-*.txt
```

## Notes

- Everything is keyboard accessible; the count is announced politely to screen readers and motion is reduced when `prefers-reduced-motion` is set.
- Fraunces and DM Sans are bundled locally under the SIL Open Font License (see `assets/fonts/OFL-*.txt`).
- If a browser blocks `localStorage` (some private modes do), the app keeps working for the session and says so under the note.
