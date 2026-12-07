# Rendering the deck

This folder holds the old Marp deck, `slides.md`. The finished pitch deck is in `docs/deck/pitch/` (see its own README); do not edit it from here.

`slides.md` is Marp-flavored Markdown. Slides are separated by `---`. Speaker notes sit in HTML comments after each slide's content. The repo has no deck dependency, so run Marp through `npx`, which downloads it on demand and adds nothing to `package.json` or `uv.lock`.

Requires Node 18 or newer. Run these from the repo root.

```powershell
# PDF
npx --yes @marp-team/marp-cli@latest docs/deck/slides.md --pdf --allow-local-files -o docs/deck/slides.pdf

# PowerPoint, with speaker notes carried into the notes pane
npx --yes @marp-team/marp-cli@latest docs/deck/slides.md --pptx --notes -o docs/deck/slides.pptx

# Live preview in a browser while editing
npx --yes @marp-team/marp-cli@latest -s docs/deck
```

Alternatively, install the Marp for VS Code extension and use its preview and export commands. It also needs no repo change.

## Notes

- The generated PDF and PPTX are build outputs. Do not commit them unless the submission needs the file.
- Only the team names on slide 10 are `{{TBD: ...}}`. Search for `{{TBD` before exporting.
- The deck must render at most 10 slides (10 here: 11 `---` lines = 2 front-matter + 9 separators).
- Slide 2 uses an ASCII diagram. `docs/architecture.md` now has a Mermaid component diagram that could replace it.
- HTML comments do not render on slides. Marp treats them as speaker notes unless they are directives.
