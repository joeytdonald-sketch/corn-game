import sys, math, colorsys
from PIL import Image, ImageFilter, ImageDraw, ImageChops
src, out = sys.argv[1], sys.argv[2]
# per Mask: centre of the face and the core ellipse kept fully solid (share of the image)
CORE = {"Daemons": (.57,.56,.22,.30), "Nereids": (.5,.5,.25,.30), "Elphin": (.5,.55,.2,.28), "Humanum": (.5,.55,.24,.30), "Sylphs": (.62,.6,.15,.22), "Duneborn": (.5,.5,.25,.3)}
for f,(cx,cy,rx,ry) in CORE.items():
    im = Image.open(f"{src}/{f}.png").convert("RGB")
    if f == "Duneborn":  # smudge the fake lettering on the brow
        box = (300, 300, 650, 360); reg = im.crop(box).filter(ImageFilter.GaussianBlur(9))
        m = Image.new("L", reg.size, 0); ImageDraw.Draw(m).rounded_rectangle((4,4,reg.size[0]-4,reg.size[1]-4), 20, fill=255); m = m.filter(ImageFilter.GaussianBlur(6))
        im.paste(reg, box, m)
    if f == "Nereids":  # gold to sea-blue
        hsv = im.convert("HSV"); h,s,v = hsv.split()
        h = h.point(lambda x: (x + 105) % 256); s = s.point(lambda x: min(255, int(x * 1.15)))
        blue = Image.merge("HSV", (h,s,v)).convert("RGB"); im = Image.blend(im, blue, .85)
    im = im.resize((640, 640), Image.LANCZOS)
    W = H = 640
    lum = im.convert("L")
    key = lum.point(lambda x: 0 if x < 30 else 255 if x > 85 else int((x - 30) / 55 * 255))
    core = Image.new("L", (W, H), 0); ImageDraw.Draw(core).ellipse(((cx-rx)*W, (cy-ry)*H, (cx+rx)*W, (cy+ry)*H), fill=255); core = core.filter(ImageFilter.GaussianBlur(18))
    vig = Image.new("L", (W, H), 0); ImageDraw.Draw(vig).ellipse((W*.05, H*.03, W*.95, H*.93), fill=255); vig = vig.filter(ImageFilter.GaussianBlur(40))
    a = ImageChops.multiply(ImageChops.lighter(key, core), vig).filter(ImageFilter.GaussianBlur(1.2))
    rgba = im.copy(); rgba.putalpha(a)
    rgba.save(f"{out}/mask_{f}.webp", quality=88, method=6)
    rgba.save(f"{src}/cut_{f}.png")
    print(f, "ok")
