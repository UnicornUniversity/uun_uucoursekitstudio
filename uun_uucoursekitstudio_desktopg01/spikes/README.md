# Spikes (phase 0)

Throw-away experiments; results are in `../../docs/phase0-findings.md`.

- `render/index.html` — uu5string, Uu5Bricks / Uu5RichTextBricks and UuBml.Draw.Diagram (incl. edit mode) rendered through uu5loader. Serve the folder with any static server (e.g. `python3 -m http.server`) and open it.
- `course-read/main.mjs` — Plus4U sign-in and read-only load of a real course branch, validated against the model schemas. Run with the Electron of uu5Mock Studio (see the header of the file). Writes course data outside the repo.
