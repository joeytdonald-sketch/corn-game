# v0.186.9: cut out one Mask on a dark background (the blue Mask of the Flood re-made in Midjourney).
# usage: cut_one.py src.png out.webp cx cy rx ry lo hi
import sys
from PIL import Image, ImageFilter, ImageDraw, ImageChops
src, out = sys.argv[1], sys.argv[2]
cx, cy, rx, ry, lo, hi = map(float, sys.argv[3:9])
im = Image.open(src).convert("RGB").resize((640, 640), Image.LANCZOS)
W = H = 640
lum = im.convert("L")
key = lum.point(lambda x: 0 if x < lo else 255 if x > hi else int((x - lo) / (hi - lo) * 255))
core = Image.new("L", (W, H), 0); ImageDraw.Draw(core).ellipse(((cx-rx)*W, (cy-ry)*H, (cx+rx)*W, (cy+ry)*H), fill=255); core = core.filter(ImageFilter.GaussianBlur(18))
vig = Image.new("L", (W, H), 0); ImageDraw.Draw(vig).ellipse((W*.03, H*.02, W*.97, H*.97), fill=255); vig = vig.filter(ImageFilter.GaussianBlur(30))
a = ImageChops.multiply(ImageChops.lighter(key, core), vig).filter(ImageFilter.GaussianBlur(1.2))
im.putalpha(a); im.save(out, quality=88, method=6); print("ok", im.size)
