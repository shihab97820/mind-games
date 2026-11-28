"""Draws the Mind Games app icon (a glowing, winking light bulb) and writes all PNG sizes.

Run from the project folder:  python tools/make_icons.py
Needs Pillow (pip install pillow).
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

S = 1024  # master drawing size
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'icons')


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def background(size):
    """Bright diagonal pink -> purple -> blue gradient with a soft light spot."""
    stops = [(0.0, (255, 94, 170)), (0.45, (139, 92, 246)), (1.0, (34, 211, 238))]
    small = 256
    img = Image.new('RGB', (small, small))
    px = img.load()
    for y in range(small):
        for x in range(small):
            t = (x + y) / (2 * (small - 1))
            for i in range(len(stops) - 1):
                if stops[i][0] <= t <= stops[i + 1][0]:
                    k = (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0])
                    px[x, y] = lerp(stops[i][1], stops[i + 1][1], k)
                    break
    img = img.resize((size, size), Image.BICUBIC).convert('RGBA')
    spot = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(spot).ellipse([size * .18, size * .1, size * .82, size * .74], fill=(255, 255, 210, 120))
    spot = spot.filter(ImageFilter.GaussianBlur(size * .12))
    return Image.alpha_composite(img, spot)


def foreground():
    """Rays + glow + bulb with a winking face, on a transparent 1024 canvas."""
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cx, cy = S / 2, 430

    # light rays
    rays = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(rays)
    n = 14
    for i in range(n):
        a = -math.pi / 2 + i * 2 * math.pi / n
        long = i % 2 == 0
        r0, r1 = 300, (480 if long else 410)
        w = 0.085 if long else 0.06
        pts = [
            (cx + r0 * math.cos(a - w), cy + r0 * math.sin(a - w)),
            (cx + r1 * math.cos(a), cy + r1 * math.sin(a)),
            (cx + r0 * math.cos(a + w), cy + r0 * math.sin(a + w)),
        ]
        d.polygon(pts, fill=(255, 241, 118, 255))
    rays_glow = rays.filter(ImageFilter.GaussianBlur(14))
    layer = Image.alpha_composite(layer, rays_glow)
    layer = Image.alpha_composite(layer, rays)

    # big glow behind bulb
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([cx - 330, cy - 330, cx + 330, cy + 330], fill=(255, 236, 80, 230))
    glow = glow.filter(ImageFilter.GaussianBlur(55))
    layer = Image.alpha_composite(layer, glow)

    bulb = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(bulb)
    R = 250
    outline = (214, 132, 0, 255)

    def bulb_shape(draw, grow, fill):
        draw.ellipse([cx - R - grow, cy - R - grow, cx + R + grow, cy + R + grow], fill=fill)
        draw.polygon([(cx - 165 - grow, cy + 175), (cx + 165 + grow, cy + 175),
                      (cx + 100 + grow, 715 + grow), (cx - 100 - grow, 715 + grow)], fill=fill)

    bulb_shape(d, 14, outline)
    bulb_shape(d, 0, (255, 217, 59, 255))
    # inner light gradient (lighter centre)
    inner = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(inner).ellipse([cx - 170, cy - 200, cx + 150, cy + 120], fill=(255, 248, 190, 255))
    inner = inner.filter(ImageFilter.GaussianBlur(50))
    inner = Image.composite(inner, Image.new('RGBA', (S, S), (0, 0, 0, 0)), bulb.split()[3])
    bulb = Image.alpha_composite(bulb, inner)
    d = ImageDraw.Draw(bulb)
    # glass shine
    d.ellipse([cx - 185, cy - 195, cx - 105, cy - 95], fill=(255, 255, 255, 235))
    d.ellipse([cx - 95, cy - 225, cx - 55, cy - 185], fill=(255, 255, 255, 200))

    # screw base
    base_top = 712
    for i, (w, col) in enumerate([(210, (148, 163, 184)), (196, (203, 213, 225)), (186, (148, 163, 184)), (172, (203, 213, 225))]):
        y = base_top + i * 34
        d.rounded_rectangle([cx - w / 2, y, cx + w / 2, y + 40], radius=18, fill=col, outline=(71, 85, 105), width=6)
    d.rounded_rectangle([cx - 62, base_top + 136, cx + 62, base_top + 186], radius=24, fill=(51, 65, 85))

    # face
    ink = (60, 30, 0, 255)
    # open eye (left) with sparkle
    d.ellipse([cx - 115, cy - 60, cx - 45, cy + 35], fill=ink)
    d.ellipse([cx - 97, cy - 45, cx - 72, cy - 18], fill=(255, 255, 255, 255))
    # winking eye (right): a happy closed arc
    d.arc([cx + 40, cy - 45, cx + 130, cy + 25], start=200, end=340, fill=ink, width=20)
    # eyebrows
    d.arc([cx - 125, cy - 120, cx - 35, cy - 60], start=210, end=330, fill=ink, width=14)
    d.arc([cx + 40, cy - 125, cx + 130, cy - 65], start=210, end=330, fill=ink, width=14)
    # big grin
    d.chord([cx - 120, cy + 10, cx + 120, cy + 185], start=0, end=180, fill=(120, 30, 20, 255), outline=ink, width=10)
    d.ellipse([cx - 55, cy + 115, cx + 55, cy + 180], fill=(255, 107, 129, 255))
    d.rectangle([cx - 100, cy + 97, cx + 100, cy + 122], fill=(255, 255, 255, 255))
    d.chord([cx - 120, cy + 10, cx + 120, cy + 185], start=0, end=180, outline=ink, width=10)
    d.line([cx - 112, cy + 97, cx + 112, cy + 97], fill=ink, width=10)
    # cheeks
    cheeks = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cheeks)
    cd.ellipse([cx - 200, cy + 30, cx - 120, cy + 90], fill=(255, 120, 140, 170))
    cd.ellipse([cx + 120, cy + 30, cx + 200, cy + 90], fill=(255, 120, 140, 170))
    cheeks = cheeks.filter(ImageFilter.GaussianBlur(6))
    bulb = Image.alpha_composite(bulb, cheeks)

    # soft drop shadow for the bulb
    shadow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    shadow.paste((60, 20, 90, 110), (0, 0), bulb.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(16))
    layer = Image.alpha_composite(layer, Image.Image.transform(shadow, (S, S), Image.AFFINE, (1, 0, 0, 0, 1, -16)))
    layer = Image.alpha_composite(layer, bulb)

    # sparkles
    sp = ImageDraw.Draw(layer)
    for (x, y, r) in [(205, 215, 26), (830, 260, 20), (790, 700, 24), (230, 690, 18)]:
        sp.polygon([(x, y - r * 2), (x + r * .45, y - r * .45), (x + r * 2, y), (x + r * .45, y + r * .45),
                    (x, y + r * 2), (x - r * .45, y + r * .45), (x - r * 2, y), (x - r * .45, y - r * .45)], fill=(255, 255, 255, 240))
    return layer


def compose(fg, scale, rounded):
    img = background(S)
    if scale != 1:
        size = int(S * scale)
        f = fg.resize((size, size), Image.LANCZOS)
        canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        canvas.paste(f, ((S - size) // 2, (S - size) // 2))
        fg = canvas
    img = Image.alpha_composite(img, fg)
    if rounded:
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * .22), fill=255)
        img.putalpha(mask)
    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    fg = foreground()
    regular = compose(fg, 0.94, rounded=True)
    maskable = compose(fg, 0.74, rounded=False)
    apple = compose(fg, 0.9, rounded=False).convert('RGB')
    for s in [48, 72, 96, 128, 144, 152, 192, 256, 384, 512]:
        regular.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f'icon-{s}.png'), optimize=True)
    for s in [192, 512]:
        maskable.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f'maskable-{s}.png'), optimize=True)
    apple.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, 'apple-touch-icon.png'), optimize=True)
    regular.resize((32, 32), Image.LANCZOS).save(os.path.join(OUT, 'favicon-32.png'), optimize=True)
    print('Icons written to', OUT)


if __name__ == '__main__':
    main()
