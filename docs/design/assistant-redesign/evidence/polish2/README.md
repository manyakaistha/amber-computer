# Amber spacing and corner polish

Tested commit `992beb2d00cd14f79806299c549bcbf734838ee8` is based on `29f82d3`.

| Viewport width | Canvas to sheet | Top bar and minimum page gutter | Pills inside sheet |
| --- | ---: | ---: | ---: |
| 1440px | 28px | 32px | 24px |
| 820px | 20px | 24px | 24px |
| 390px | 16px | 16px | 16px |

The sheet inset adds the corresponding safe-area inset. The composer uses the page gutter and 16px of internal padding. Activity and Sandbox demo sit beneath the scrollport with a 16px gap above them. Page content has bottom padding so the last item can scroll clear of both pills. At narrow widths, Search uses its icon and accessible name when History needs the space.

## Corner tokens

| Token | Radius | Uses |
| --- | ---: | --- |
| `--radius-control` | 14px | Rectangular buttons and tab controls |
| `--radius-field` | 16px | Search and form fields |
| `--radius-segment` | 20px | Segmented groups |
| `--radius-card` | 24px | Cards, panels, and composer |
| `--radius-dialog` | 28px | Dialogs and Activity |
| `--radius-sheet` | 36px desktop, 32px at 1080px and below | Workspace sheet and top bar |
| `--radius-pill` | 999px | Pill controls |

The rectangular controls use `corner-shape: squircle` where supported and fall back to the token's `border-radius`. Pills keep their round ends.

## Verification

Both verifiers ran on macOS against separate fresh demo directories. Wait for the demo to report both seeded jobs and print `Ctrl+C to stop.` before running a verifier. The first navigation attempt opened the inbox during seeding and timed out. The run after readiness passed with the existing assertions.

```sh
npm ci --prefix apps/mission_control
uv sync --all-packages --extra voice
mkdir -p var
npm run build --prefix apps/mission_control

voice_dir="$(mktemp -d "$PWD/var/polish2-voice.XXXXXX")"
say -v Samantha -r 140 -o "$voice_dir/sample.aiff" "Brief me on what needs attention."
ffmpeg -i "$voice_dir/sample.aiff" -af 'adelay=750,apad=pad_dur=2.2' -ar 48000 -ac 1 -c:a pcm_s16le var/voice_sample.wav

AMBER_TOKEN="$(openssl rand -hex 24)" AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  uv run --no-sync --all-packages --extra voice python scripts/demo.py \
  --dir "$(mktemp -d "$PWD/var/polish2.XXXXXX")" --manual-rev-b --ui dev \
  --amberd-port 9200 --demo-port 9210 --ui-port 5683

uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
  --url http://127.0.0.1:5683 --audio var/voice_sample.wav --out var/polish2-cap

# Stop the demo and start it again with a fresh directory before navigation.
uv run --no-project --with playwright python scripts/verify_navigation.py \
  --url http://127.0.0.1:5683 --out var/polish2-nav
```

| Check | Result |
| --- | --- |
| Production build | Passed. Vite emitted chunk-size and dependency directive warnings. |
| Assistant capture | Passed at 1440px, 820px, and 390px. Live Codex chat, voice focus, 44px mobile targets, typed approval, and receipt after reload passed. There were no page errors or horizontal overflow. |
| Navigation | Passed. Activity hover, pinning, dismissal, keyboard focus, touch, request links, and top navigation passed. There were no page errors or layout failures. |
| Visual review | Opened all three home widths and checked the sheet, composer, and floating pills. The second pass fixed clipped mobile job tabs and increased clearance above the pills. A 320px spot check confirmed the home page and job tabs fit. |

The local transcription read "Brief" as "Breathe" in the fixture. The capture exercised the existing Edit flow and passed.

## Screenshots

| View | Evidence |
| --- | --- |
| Home | [1440px](home-1440.png), [820px](home-820.png), [390px](home-390.png) |
| Inbox and job tabs | [820px inbox](inbox-820.png), [390px job](job-390.png) |
| Composer beneath a review card | [390px](money-review-390.png) |
| Open Activity | [1440px popover](activity-1440.png), [390px sheet](activity-390.png) |
| Search field and dialog | [390px](search-390.png) |
