# coco-web

Website for [COCO-Lite](https://github.com/EnclaveX-Labs/COCO): attested open-weight LLMs,
sealed in your own container.

Plain HTML and CSS. No build step, no scripts, no cookies and no third-party requests.
Deployed on Vercel; `vercel.json` sets a strict Content-Security-Policy and other security
headers.

## Local preview

```bash
python3 -m http.server 8000
```

## Brand assets

| File | Use |
|---|---|
| `assets/logo-mark.svg` | Mark in COCO blue (`#1D3FE6`) |
| `assets/logo-mark-black.svg`, `assets/logo-mark-white.svg` | Single-colour marks |
| `assets/logo-light.svg`, `assets/logo-dark.svg` | Mark with wordmark, for light and dark backgrounds |
| `favicon.svg`, `apple-touch-icon.png`, `og.jpg` | Browser icon, home-screen icon, link preview |

Keep clear space around the mark of at least half its width. Don't recolour it outside
blue, black and white, and don't add effects.

## Design

Pale paper with a fine grain, hairline frames, corner figures in brackets, a condensed
serif for headings, mono pills for buttons and labels, and navy blocks for the figures.
Every figure on the page is a real measurement or a documented property of COCO; don't
add numbers that aren't.

All motion is CSS (the boot log typing, headings rising out of a blur on scroll, the
speed cards widening on hover) and switches off under `prefers-reduced-motion`.

Headings use [Instrument Serif](https://github.com/Instrument/instrument-serif), served
from `fonts/` as a Latin subset. It is licensed under the SIL Open Font License; see
`fonts/InstrumentSerif-OFL.txt`.

The sphere in "three ways in" (`assets/core.webp`) is rendered from procedural noise by
`tools/render_core.py` (Python with numpy and Pillow):

```bash
python3 tools/render_core.py assets/core.webp 1000
```

The link preview (`og.jpg`, 1200 x 630) is rendered from `tools/og.html` with headless
Chrome (`--allow-file-access-from-files --window-size=1200,630 --screenshot`).
