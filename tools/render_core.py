"""Render the COCO 'sealed core': a lit, cloud-textured sphere in a single blue ramp.

Procedural (3D Perlin fBm with domain warping), so it is our own artwork.
Usage: python render_core.py OUT.webp [size]
"""
import sys
import numpy as np
from PIL import Image

OUT = sys.argv[1]
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 1100
SS = 2  # supersample for a clean edge
N = SIZE * SS

rng = np.random.default_rng(11)
perm = np.concatenate([rng.permutation(256)] * 2)
G = np.array([[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
              [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]], dtype=np.float32)


def fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def perlin(p):
    pi = np.floor(p).astype(np.int64)
    pf = (p - pi).astype(np.float32)
    X, Y, Z = (pi[:, 0] & 255), (pi[:, 1] & 255), (pi[:, 2] & 255)
    u, v, w = fade(pf[:, 0]), fade(pf[:, 1]), fade(pf[:, 2])

    def g(dx, dy, dz):
        h = perm[perm[perm[X + dx] + Y + dy] + Z + dz] % 12
        gr = G[h]
        return gr[:, 0] * (pf[:, 0] - dx) + gr[:, 1] * (pf[:, 1] - dy) + gr[:, 2] * (pf[:, 2] - dz)

    x00 = g(0, 0, 0) + u * (g(1, 0, 0) - g(0, 0, 0))
    x10 = g(0, 1, 0) + u * (g(1, 1, 0) - g(0, 1, 0))
    x01 = g(0, 0, 1) + u * (g(1, 0, 1) - g(0, 0, 1))
    x11 = g(0, 1, 1) + u * (g(1, 1, 1) - g(0, 1, 1))
    y0 = x00 + v * (x10 - x00)
    y1 = x01 + v * (x11 - x01)
    return y0 + w * (y1 - y0)


def fbm(p, octaves, lac=2.03, gain=0.5, ridged=False):
    total = np.zeros(len(p), np.float32)
    amp, freq, norm = 1.0, 1.0, 0.0
    for i in range(octaves):
        n = perlin(p * freq + i * 17.3)
        if ridged:
            n = 1.0 - np.abs(n) * 1.6
        total += amp * n
        norm += amp
        amp *= gain
        freq *= lac
    return total / norm


# Sphere geometry (view from +z, image y down)
ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
nx = (xs + 0.5) / N * 2 - 1
ny = -((ys + 0.5) / N * 2 - 1)
r2 = nx * nx + ny * ny
inside = r2 <= 1.0
nz = np.sqrt(np.clip(1 - r2, 0, 1))

idx = np.nonzero(inside)
P = np.stack([nx[idx], ny[idx], nz[idx]], axis=1).astype(np.float32)

# Tilt the texture so the swirls don't line up with the screen
a, b = 0.35, -0.5
Rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]], np.float32)
Ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]], np.float32)
Q = P @ Rx.T @ Ry.T

# Domain warp, twice, for swirling weather-like structure
w1 = np.stack([fbm(Q * 1.3 + o, 4) for o in (0.0, 5.2, 9.7)], axis=1)
Q1 = Q * 1.5 + 0.75 * w1
w2 = np.stack([fbm(Q1 * 1.7 + o, 4) for o in (3.1, 7.7, 1.9)], axis=1)
Q2 = Q1 + 0.55 * w2

masses = fbm(Q * 1.1 + 20, 5)                      # large darker/lighter regions
clouds = fbm(Q2 * 2.2, 7, gain=0.52)               # swirled cloud field
wisps = fbm(Q2 * 6.0 + 3, 5, gain=0.55, ridged=True)  # fine streaks

land = np.clip((masses + 0.05) * 3.2, 0, 1)
cl = np.clip((clouds + 0.16) * 1.9, 0, 1) ** 1.1
height = 0.35 * land + 0.65 * cl + 0.18 * np.clip(wisps, 0, 1) * cl
albedo = 0.30 + 0.14 * land + 0.50 * cl + 0.10 * np.clip(wisps, 0, 1) * cl

# Put fields back on the image grid
H = np.zeros((N, N), np.float32); H[idx] = height
A = np.zeros((N, N), np.float32); A[idx] = albedo

# Bump: perturb the normal with the height gradient (in image space)
gy, gx = np.gradient(H)
bump = 1.6 * SS
pnx = nx - gx * bump
pny = ny + gy * bump
pnz = nz.copy()
ln = np.sqrt(pnx ** 2 + pny ** 2 + pnz ** 2) + 1e-6
pnx, pny, pnz = pnx / ln, pny / ln, pnz / ln

L = np.array([-0.5, 0.5, 0.71], np.float32); L /= np.linalg.norm(L)
diff = pnx * L[0] + pny * L[1] + pnz * L[2]
diff = np.clip((diff + 0.3) / 1.3, 0, 1) ** 1.15           # wrapped Lambert, soft terminator
Hv = np.array([L[0], L[1], L[2] + 1]); Hv /= np.linalg.norm(Hv)
spec = np.clip(pnx * Hv[0] + pny * Hv[1] + pnz * Hv[2], 0, 1) ** 40 * 0.18

limb = np.clip(nz, 0, 1) ** 0.35                     # darken toward the edge
lum = A * (0.10 + 0.95 * diff) * (0.55 + 0.45 * limb) + spec * cl.mean()
lum = np.clip(lum, 0, 1)

# Single-blue ramp, matched to the site's navy
stops = np.array([0.0, 0.18, 0.38, 0.6, 0.82, 1.0])
cols = np.array([
    [10, 22, 36], [24, 46, 72], [50, 88, 128], [96, 141, 182], [170, 202, 230], [232, 242, 250],
], np.float32)
rgb = np.stack([np.interp(lum, stops, cols[:, c]) for c in range(3)], axis=-1)

# Thin atmosphere on the lit rim
rim = np.clip(1 - nz, 0, 1) ** 4 * np.clip(nx * L[0] + ny * L[1] + 0.4, 0, 1)
rgb += rim[..., None] * np.array([90, 140, 190], np.float32) * 0.45
rgb = np.clip(rgb, 0, 255)

# Anti-aliased alpha
r = np.sqrt(r2)
alpha = np.clip((1.0 - r) * N / 2 / 1.2, 0, 1) * 255

img = np.dstack([rgb, alpha]).astype(np.uint8)
im = Image.fromarray(img, "RGBA").resize((SIZE, SIZE), Image.LANCZOS)
im.save(OUT, quality=84, method=6)
print("saved", OUT, im.size)
