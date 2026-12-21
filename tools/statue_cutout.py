import sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
a = np.asarray(im).astype(np.float32)
L = a @ np.array([0.299, 0.587, 0.114], np.float32)
H, W = L.shape
# Background: smooth grey gradient. Per row, interpolate between the clear left and right strips.
left = np.median(L[:, 40:260], axis=1)
right = np.median(L[:, W-260:W-40], axis=1)
xs = np.linspace(0, 1, W, dtype=np.float32)[None, :]
bg = left[:, None] * (1 - xs) + right[:, None] * xs
# Smooth along y to remove noise
k = np.ones(61, np.float32) / 61
bg = np.apply_along_axis(lambda c: np.convolve(np.pad(c, 30, mode="edge"), k, "valid"), 0, bg)
chroma = np.abs(a[..., 1] - (a[..., 0] + a[..., 2]) / 2)
diff = np.abs(L - bg) + chroma * 1.5
m = Image.fromarray(((diff > 22) * 255).astype(np.uint8))
m = m.filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.MinFilter(31))   # close gaps
m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))   # drop specks
# Fill holes: flood the background from the border, everything else is the statue.
g = Image.new("L", (W + 2, H + 2), 0); g.paste(m, (1, 1))
ImageDraw.floodfill(g, (0, 0), 128)
obj = (np.asarray(g)[1:-1, 1:-1] != 128)
alpha = Image.fromarray((obj * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
rgba = im.copy(); rgba.putalpha(alpha)
rgba.save(out)
print("statue pixels:", obj.mean().round(3))
