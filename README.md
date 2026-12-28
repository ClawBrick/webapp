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
version, size and SHA-256 in the Start section and the two download links in
`index.html`. Until the app is signed with a Developer ID and notarized, the questions explain
how to open it the first time.

## Privacy policy

`privacy/index.html` is the policy of ClawBrick on the Mac App Store. The app and the store page
link to https://clawbrick.com/privacy, so keep that address. Its text is kept in step with
`desktop/appstore/PRIVACY.md` in COCO-infra.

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

Flat blocks of cream paper, COCO blue (`#1D3FE6`), deep navy and a pale tint of the blue, with
yellow for the one thing to notice. A light serif for the voice, a tight sans for the rest, and
every picture drawn in halftone dots. Colours are variables at the top of `styles.css`; the
pictures and the script have the same palette in `tools/dots.mjs` (`C`) and `app.js` (`PALETTE`).
Every figure on the page is a real measurement or a documented property of COCO; don't add
numbers that aren't.

`app.js` adds the motion:

- the dot pictures: each decrypts from noise when it first comes on screen, and scrambles under
  a pointer. The script reads the dots from the SVG itself;
- the film: a 47-second scripted demo of the desktop app (lock, seal, ask, cite, remember,
  delegate, prove) with a tab for each scene and a row of dots to scrub. Scenes are plain HTML;
  timing lives in attributes: `data-at` and `data-out` (ms from the scene start), `data-type`
  (typing), `data-stream` (word by word), `data-press`, `data-hit` and cursor paths in
  `data-path`. It plays when on screen and stays paused under `prefers-reduced-motion`;
- the attestation playground ("Now try to fool it"), which runs the control plane's checks on
  made-up values in the browser;
- the memory picker for models, and copy buttons on commands.

The page reads without JavaScript.

Headings use [Newsreader](https://github.com/productiontype/Newsreader) and text uses
[Inter Tight](https://github.com/rsms/inter-tight), both as Latin variable webfonts served from
`fonts/`. Both are under the SIL Open Font License; see the `-OFL.txt` files there.

### The dot pictures

`node tools/dots.mjs` draws everything in `assets/dots/` (Node, no packages). The processor,
padlock, plug, key, receipt and speech bubble are small 3D models, lit and then dithered. Icons
are typed out as text in the script. `tools/wordmark.txt` is the footer's "COCO", one character
per dot.

`og.jpg` (1200 x 630) is rendered from `tools/og.html` with headless Chrome
(`--allow-file-access-from-files --window-size=1200,630 --screenshot`). The files behind
earlier versions are no longer used: `assets/core.webp`, `assets/grain.svg`,
`assets/harpocrates-ink.webp`, `tools/render_core.py`, `tools/statue_cutout.py` and
`tools/statue_ink.py`.
