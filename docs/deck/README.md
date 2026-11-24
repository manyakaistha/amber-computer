# Rendering the deck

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
- The last slide of `slides.md` lists every `{{TBD: ...}}` placeholder. Search the file for `{{TBD` before exporting, and fill each one from the run named in that table.
- Slide 2 uses an ASCII diagram. Replace it with the figure from `docs/architecture.md` once that file lands.
- HTML comments do not render on slides. Marp treats them as speaker notes unless they are directives.
