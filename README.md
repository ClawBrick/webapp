# coco-web

Website for [COCO-Lite](https://github.com/EnclaveX-Labs/COCO): attested open-weight LLMs,
sealed in your own container.

Plain HTML and CSS, plus one small first-party script (`app.js`) for the interactive parts.
No build step, no dependencies, no cookies, no storage and no third-party requests.
Deployed on Vercel; `vercel.json` sets a strict Content-Security-Policy (scripts from this
origin only) and other security headers.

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

CSS handles the boot log typing, headings rising out of a blur on scroll and the speed
cards widening on hover. `app.js` adds the rest:

- a floating section bar once the hero scrolls away;
- the scroll story, where files on a machine fly into the seal one by one;
- the manifesto whose words light up as it scrolls through;
- the attestation playground ("now try to fool it"), which runs the control plane's
  checks on made-up values in the browser;
- the plain llama.cpp vs COCO situations as tabs, the memory picker for models, and
  copy buttons on commands.

Every part reads in full without JavaScript, and motion switches off under
`prefers-reduced-motion`.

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
