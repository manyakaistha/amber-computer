# Amber workspace depth

Captured on Linux at `61562425e36329a54a9f9b1451b094cd87106d40`, based on `b8e5785`. The perimeter gutter exposes the bevel and cast shadows around the workspace sheet. The second pass restored the effective mobile page inset to keep the Decisions badge in view at 390 px, tightened chip shadows inside the scroll row, and softened the shallow controls. The composer, navigation tracks and review wells retain the deeper tint.

- [Home](home-1440.png), [mobile home](home-390.png), [voice transition](transition-1440.png) and [pending send](voice-pending-390.png)
- [Thread and action card](thread-1440.png), [money review](money-review-1440.png), [mobile money review](money-review-390.png), [receipt](receipt-1440.png) and [stale review](stale-1440.png)
- [Inbox](inbox-1440.png), [Jobs](jobs-1440.png), [job detail](job-1440.png) and [Connections](connections-1440.png)
- [History drawer](history-1440.png), [Activity](activity-open.png), [mobile Activity](activity-390.png) and [search dialog](search-dialog-1440.png)

Visual review paired the new desktop, tablet and mobile PNGs with the matching [final redesign](../final/) and [first depth pass](../neo/) captures where available. The original material references were `review-desktop.png`, `detail-desktop.png` and `jobs-desktop.png` under `docs/design/independent-workspace/tactile-evidence/` at `34e511b`.

## Commands

```bash
npm ci --prefix apps/mission_control
uv sync --all-packages --extra voice
mkdir -p var
npm run build --prefix apps/mission_control

espeak-ng -v en-us -s 155 -w var/neo2-raw.wav 'Brief me on what needs attention.'
ffmpeg -i var/neo2-raw.wav -af 'adelay=750,apad=pad_dur=2.2' \
  -ar 48000 -ac 1 -c:a pcm_s16le var/neo2-voice.wav

AMBER_TOKEN="$(.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(32))')" \
  AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  .venv/bin/python scripts/demo.py --dir "$(mktemp -d "$PWD/var/neo2-final-demo.XXXXXXXX")" \
  --fresh --manual-rev-b --ui dev --amberd-port 9040 --demo-port 9050 --ui-port 5503

uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
  --url http://127.0.0.1:5503 --out var/neo2-final-capture --audio var/neo2-voice.wav
uv run --no-project --with playwright python scripts/verify_navigation.py \
  --url http://127.0.0.1:5503 --out var/neo2-final-navigation
```

The production build and both scripts passed. The assistant run uses Playwright Chromium, live Codex chat with `gpt-6.1-terra`, local faster-whisper `tiny.en` and a fake microphone playing the eSpeak NG 1.52.0 WAV. The final run's Retry entry comes from the deliberately simulated unavailable state. Live chat, typed confirmation, receipt reload and stale review all passed. The navigation run uses system Chromium against the same seeded demo. The demo exited and all three ports closed. [Assistant report](capture-summary.json) · [Navigation report](navigation-verification.json)

A separate Chromium check exercised the card press with and without reduced motion and captured the search dialog. Voice recording and the pending-send cue also passed with reduced motion. Search glass rendered opaque when reduced transparency was enabled.

## Contrast

Ratios use WCAG sRGB relative luminance. The table uses the darker fill for gradients and composites the darkest glass stop over black. It measures fill colors before inset shadows.

| Surface | Main text | Secondary text | Muted text | Focus outline |
| --- | ---: | ---: | ---: | ---: |
| Workspace sheet | 12.85:1 | 6.49:1 | 6.02:1 | 5.41:1 |
| Raised card or chip | 13.22:1 | 6.68:1 | 6.19:1 | 5.57:1 |
| Composer, navigation and fact wells | 11.81:1 | 5.97:1 | 5.54:1 | 4.97:1 |
| Warm money review | 12.55:1 | 6.34:1 | 5.88:1 | 5.29:1 |
| Glass over black | 10.12:1 | 5.12:1 | 4.74:1 | 4.26:1 |

Chromium samples taken behind the live text measured 5.54:1 for the composer and search placeholders, 5.97:1 for fact-well text, 6.01:1 for muted Activity text and 7.17:1 for secondary text on the raised Home card. The outline measured 5.68:1 outside the composer and 3.50:1 against the shadowed inside edge of the search field. White primary labels measured 8.58:1 at rest and 11.13:1 on hover.
