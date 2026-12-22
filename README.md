# Website

The site for ClawBrick-COCO (clawbrick.com): open-weight LLMs, sealed on your own machine.
The product itself, including the desktop app, is in
[ClawBrick/COCO-infra](https://github.com/ClawBrick/COCO-infra).

Plain HTML and CSS, plus one small first-party script (`app.js`) for the interactive parts.
No build step, no dependencies, no cookies, no storage and no third-party requests.
`deploy/headers.conf` sets a strict Content-Security-Policy (scripts from this origin only) and
other security headers.

## Deployment

A push to `main` runs `.github/workflows/deploy.yml`: it builds the `Dockerfile` (nginx serving
these files on port 3000), pushes `ghcr.io/clawbrick/website:main`, then connects to the server
over SSH and replaces the `clawbrick-dev` container behind Traefik, which serves clawbrick.com
with a Let's Encrypt certificate. Pull requests only build the image.

Deployment is skipped until the repository variable `REMOTE_SERVER_ADDRESS` is set. The `prod`
environment needs the secrets `SERVER_USERNAME`, `REMOTE_SERVER_KEY`, `SSH_PORT`,
`GHCR_USERNAME` and `GHCR_TOKEN`. The server needs Docker, and Traefik on the `traefik_web`
network.

Try the container locally:

```bash
docker build -t clawbrick-web . && docker run --rm -p 9083:3000 clawbrick-web
```

## Local preview

```bash
python3 -m http.server 8000
```

## Desktop download

`download/ClawBrick-COCO_<version>_aarch64.dmg` is the macOS installer built in COCO-infra with
`./scripts/build-desktop-dmg.sh`, served from this site (`deploy/nginx.conf`
sends it as an attachment and redirects older links). To release a new build, replace the file and its `.sha256`, then update the
version, size and SHA-256 in the Get started card and the two download links in
`index.html`. Until the app is signed with a Developer ID and notarized, the card explains
how to open it the first time.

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

Paper and ink: cream paper, COCO blue as the only ink, Instrument Serif for the voice with
a faded second line, monospace for labels, square buttons with arrows and dashed rules. Deep
ink panels hold the product. Every figure on the page is a real measurement or a documented
property of COCO; don't add numbers that aren't.

`app.js` adds the motion:

- the hero bust, an engraving drawn in CSS (the ink image seen through hatching) with a sheet
  of hex ciphertext that decrypts top-down; a pointer re-encrypts the part under it;
- the film: a 47-second scripted demo of the desktop app (lock, seal, ask, cite, remember,
  delegate, prove) with an edit-style deck: chapters, the scene line, label and value pairs,
  and a clip timeline over a waveform with a playhead you can drag. Scenes are plain HTML;
  timing lives in attributes: `data-at` and `data-out` (ms from the scene start), `data-type`
  (typing), `data-stream` (word by word), `data-press`, `data-hit` and cursor paths in
  `data-path`. It plays when on screen and stays paused under `prefers-reduced-motion`;
- the attestation playground ("now try to fool it"), which runs the control plane's checks on
  made-up values in the browser;
- the memory picker for models, and copy buttons on commands.

The page reads without JavaScript.

Headings use [Instrument Serif](https://github.com/Instrument/instrument-serif), served
from `fonts/`: the regular as a Latin subset and the italic as the upstream webfont. It is licensed under the SIL Open Font License; see
`fonts/InstrumentSerif-OFL.txt`.

### The statue

Harpocrates, bronze, about 50 BCE, Cleveland Museum of Art 1972.6, released as CC0 through
the museum's Open Access programme. `assets/harpocrates-ink.webp` is black ink whose alpha is
the bust's tone, made from the museum's print image with two scripts (Python with numpy and
Pillow):

```bash
python3 tools/statue_cutout.py 1972.6_print.jpg cut.png
python3 tools/statue_ink.py cut.png ink.png preview.jpg
```

then save `ink.png` as WebP with its alpha channel.

The sphere (`assets/core.webp`, rendered by `tools/render_core.py`) and the grain are used
only by the link preview. `og.jpg` (1200 x 630) is rendered from `tools/og.html` with headless
Chrome (`--allow-file-access-from-files --window-size=1200,630 --screenshot`).
