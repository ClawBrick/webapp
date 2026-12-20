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
| `favicon.svg`, `apple-touch-icon.png`, `og.png` | Browser icon, home-screen icon, link preview |

Keep clear space around the mark of at least half its width. Don't recolour it outside
blue, black and white, and don't add effects.
