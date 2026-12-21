import sys, numpy as np
from PIL import Image, ImageFilter
cut = Image.open(sys.argv[1])
box = (560, 110, 1800, 1340)          # head, gesture and shoulder
b = cut.crop(box)
W = 720; b = b.resize((W, round(b.height * W / b.width)), Image.LANCZOS)
a = np.asarray(b).astype(np.float32) / 255
L = a[..., :3] @ np.array([.299, .587, .114], np.float32)
m = a[..., 3]
# Equalise luminance inside the statue so dark bronze gets the full tonal range.
vals = L[m > .5]
ranks = np.searchsorted(np.sort(vals), L) / len(vals)
eq = np.clip(ranks, 0, 1) ** 0.9
ink = (1 - eq)
ink = 0.12 + 0.88 * ink                # keep a little ink everywhere on the figure
# Fade the bottom so the bust dissolves into the page.
H = ink.shape[0]
y = np.linspace(0, 1, H)[:, None]
fade = np.clip((0.97 - y) / 0.30, 0, 1) ** 1.4
alpha = np.clip(ink * m * fade, 0, 1)
out = np.zeros((H, W, 4), np.uint8); out[..., 3] = (alpha * 255).round()
Image.fromarray(out).save(sys.argv[2], optimize=True)
prev = Image.new("RGB", (W, H), (243, 238, 227))
blue = Image.new("RGB", (W, H), (29, 63, 230))
prev.paste(blue, (0, 0), Image.fromarray(out[..., 3]))
prev.save(sys.argv[3])
print(W, H)
