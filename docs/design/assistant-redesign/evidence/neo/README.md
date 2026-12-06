# Amber tactile materials

Captured at `fd3ee549fed8c9b726248701a8e9be183aeef277` on `design/assistant-redesign--neo`. The 38 assistant captures cover 1440 × 1000, 820 × 960, and 390 × 844. Four additional images record desktop and mobile navigation and Activity.

- [Home](home-1440.png), [voice transition](transition-1440.png), [voice pending-send](voice-pending-390.png), and [thread](thread-1440.png)
- [Inbox](inbox-1440.png), [Jobs](jobs-1440.png), [job detail](job-1440.png), and [Connections](connections-1440.png)
- [Money review](money-review-1440.png), [history drawer](history-390.png), [receipt](receipt-1440.png), and [stale review](stale-1440.png)
- [Desktop Activity](activity-open.png) and [mobile Activity](activity-mobile.png)

The first visual review led to a lighter composer fill and softer card shadows. The second led to a shallower search button, calmer table header, and a slight teal tint on raised selections. All final PNGs were opened and reviewed side by side with the corresponding [redesign captures](../fe/) or [navigation captures](../gaps/nav/) and the closest material reference at `34e511b` in `docs/design/independent-workspace/`.

## Commands

```bash
npm ci --prefix apps/mission_control
uv sync --all-packages --extra voice
mkdir -p var
npm run build --prefix apps/mission_control

espeak-ng -v en-us -s 165 -w var/amber.raw.wav 'Brief me on what needs attention.'
ffmpeg -i var/amber.raw.wav -af 'adelay=360,apad=pad_dur=2.8' \
  -ar 48000 -ac 1 -c:a pcm_s16le var/neo-espeak.wav

AMBER_TOKEN=$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))') \
  AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  uv run --all-packages --extra voice python scripts/demo.py \
  --manual-rev-b --ui dev --dir "$(mktemp -d var/neo.XXXX)" \
  --amberd-port 9000 --demo-port 9010 --ui-port 5463

uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
  --out var/neo-capture.qsqx --url http://127.0.0.1:5463 --audio var/neo-espeak.wav

uv run --no-project --with playwright python scripts/verify_navigation.py \
  --url http://127.0.0.1:5463 --out var/neo-nav-final.Xtgl
```

The demo ran in a separate terminal. Navigation used a second fresh sandbox on the same ports after seeding finished. The assistant run used Playwright's bundled Linux Chromium. The navigation run used `/usr/bin/chromium`. The speech fixture used a locally extracted eSpeak NG 1.52.0 and a mono 48 kHz WAV.

The [assistant run](capture-summary.json) passed with local transcription and live Codex chat. The recorded Retry came from the simulated outage used for the unavailable screenshot. See the [final verification](../final-503/README.md) for the live timeout trace. Typed confirmation recorded one draft, the receipt survived reload, the earlier review became stale, and voice confirmation returned 403. The [navigation run](navigation-verification.json) passed all 44 px and overflow checks at 1024, 820, and 390 px, along with keyboard, touch, and reduced-motion checks.

A Chromium comparison on the same demo data swapped in the baseline CSS from `22228e9`. The sampled shell, Home, Inbox, Jobs, job detail, and Connections bounds matched at all three capture widths.

## Contrast

Ratios use the sRGB relative luminance of the colors resolved by Chromium. Glass uses the conservative case of the translucent face composited over black. The ghost fill is composited over the recessed surface. The focus outline is compared with the adjacent light surface.

| Surface | Body | Secondary | Muted | Focus outline |
| --- | ---: | ---: | ---: | ---: |
| Canvas | 13.17:1 | 6.66:1 | 5.11:1 | 4.65:1 |
| Raised card and chip | 14.17:1 | 7.17:1 | 5.50:1 | 5.00:1 |
| Recessed track and field | 12.38:1 | 6.26:1 | 4.80:1 | 4.37:1 |
| Composer and review well | 12.85:1 | 6.49:1 | 4.98:1 | 4.54:1 |
| Raised selection | 13.48:1 | 6.82:1 | 5.23:1 | 4.76:1 |
| Warm review card | 12.55:1 | 6.34:1 | 4.87:1 | 4.43:1 |
| Teal wash | 11.81:1 | 5.97:1 | 4.58:1 | 4.17:1 |
| Ghost well over recessed fill | 12.38:1 | 6.26:1 | 4.80:1 | 4.37:1 |
| Glass over black | 11.74:1 | 5.93:1 | 4.55:1 | 4.14:1 |

White primary-button text measures 8.58:1 at rest and 11.13:1 on hover. Chromium also verified the pressed chip shadow, primary inset, 2 px keyboard outline, disabled tactile transitions with reduced motion, and opaque glass fallback with higher contrast.
