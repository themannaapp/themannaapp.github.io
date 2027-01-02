#!/usr/bin/env python3
"""Draws the pixel wheat field on the landing page: img/land-day.png and img/land-eve.png.
Same place and colors as img/scenes/01.svg. Run it again after changing it: python3 scripts/draw-landing.py"""
import math, random, struct, zlib
from pathlib import Path

W, H, HZ, SUN = 640, 200, 132, 352          # HZ is the horizon row, SUN the column the field runs toward
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
DAY = dict(sky=['#C4DDEE', '#D3E2EA', '#E3E4DB', '#F0E5CD', '#FBE6C4'], glow='#FFF1CC', sun='#FFF8E2', star=None, cloud='#FFFFFF', cloud2='#E6ECEC',
           mt='#B4BFD6', mt2='#CCD3E2', snow='#F6F4EE', hill='#A3B4C4', hill2='#8FA9A2', tree='#5E7E66', tree2='#7F9C7C',
           f1='#E0B45C', f2='#CF9F48', f3='#EBC878', wall='#D9BE9C', wall2='#B99A78', roof='#A6523F', roof2='#864032', door='#4B3A33',
           post='#7A5638', post2='#A07A50', rail='#8E6844', st='#A87A30', ear='#F4D68A', ear2='#D9A94A', bird='#6E7F8E')
EVE = dict(sky=['#1F2943', '#2B2E4C', '#3D3859', '#543F63', '#7A5268'], glow='#B87468', sun='#FFC987', star='#C9CBE6', cloud='#62557C', cloud2='#4C466C',
           mt='#4A4470', mt2='#5D5280', snow='#A58DA6', hill='#383A60', hill2='#2B3150', tree='#1E2A40', tree2='#2C3A52',
           f1='#B98443', f2='#966437', f3='#D9A455', wall='#8D6B6A', wall2='#674C58', roof='#643444', roof2='#4B2839', door='#F4BE6A',
           post='#3B2A38', post2='#5E4249', rail='#4A3440', st='#6B4636', ear='#E3B062', ear2='#A87443', bird='#15192C')


def draw(p):
    rnd = random.Random(7)
    g = [[None] * W for _ in range(H)]

    def px(x, y, c):
        if 0 <= x < W and 0 <= y < H:
            g[y][x] = p[c] if c in p else c

    def box(x, y, w, h, c):
        for j in range(h):
            for i in range(w):
                px(x + i, y + j, c)

    def dith(x, y, t):
        return t > (BAYER[y % 4][x % 4] + .5) / 16

    sky = p['sky']
    for y in range(HZ + 4):
        t = (y / (HZ + 3)) ** 1.25 * (len(sky) - 1)
        k = min(int(t), len(sky) - 2)
        for x in range(W):
            px(x, y, sky[k + dith(x, y, t - k)])
    if p['star']:
        for _ in range(60):                  # none where the headline sits
            px((rnd.randrange(425, W + 140)) % W, int(rnd.random() ** 1.5 * 88), 'star')
    sy = HZ - 15
    for y in range(HZ):
        for x in range(SUN - 75, SUN + 76):
            d = math.hypot(x - SUN, y - sy)
            if d <= 17:
                px(x, y, 'sun')
            elif dith(x, y, .95 - (d - 17) / 55):
                px(x, y, 'glow')
    for cx, cy, s in ((70, 58, 1), (452, 46, 1.15), (588, 78, .8)):
        for dx, dy, r in ((-16, 0, 6), (-6, -4, 9), (7, -2, 8), (18, 1, 5)):
            for y in range(-10, 4):
                for x in range(-10, 11):
                    if math.hypot(x, y * 1.3) <= r * s:
                        Y = int(cy + dy * s + y)
                        if Y <= cy + 2:
                            px(int(cx + dx * s + x), Y, 'cloud2' if Y > cy - 1 else 'cloud')
    for mx, mh in ((505, 42), (560, 30), (472, 24), (612, 25), (92, 30), (140, 21), (44, 19)):
        for y in range(mh):
            for x in range(-int(y * 1.35) - 1, int(y * 1.35) + 2):
                cap = y < mh * .3 + (x * 7 % 5) - 2
                px(mx + x, HZ - mh + y, 'snow' if cap and x < y * .4 else 'mt2' if x < y * .25 + (y * 3 % 4) else 'mt')
    for x in range(W):
        a = int(HZ - 7 - 5 * math.sin(x / 47 + 1) - 3 * math.sin(x / 19))
        b = int(HZ - 2 - 3 * math.sin(x / 61 + 3) - 2 * math.sin(x / 23))
        for y in range(a, HZ + 5):
            px(x, y, 'hill' if y < b else 'hill2')
    for x in range(W):                       # rows of wheat, narrowing to the sun
        for y in range(HZ + 2, H):
            d = y - HZ + 3
            row = math.floor((x - SUN) / d * 2.6)
            fine = d < 7 or abs(x - SUN) * 2.6 / d / d > .4      # too thin to draw as rows: plain wheat, or it shimmers
            px(x, y, 'f2' if row % 2 and not fine else ('f3' if dith(x, y, .55 - d / 90) else 'f1'))
            if d > 14 and row % 2 == 0 and rnd.random() < .05:
                px(x, y, 'ear')
    for cx, n in ((300, 4), (386, 3), (470, 6), (560, 5), (210, 5), (120, 4), (20, 4), (622, 3)):
        for i in range(n):
            r = rnd.choice((3, 4, 5)); tx = cx + i * 7
            for y in range(-r, r + 1):
                for x in range(-r, r + 1):
                    if x * x + y * y <= r * r + 1:
                        px(tx + x, HZ - r + 2 + y, 'tree2' if x + y < -r // 2 else 'tree')
    bx, by = 412, HZ + 4                      # barn and silo
    box(bx, by - 17, 15, 17, 'wall'); box(bx + 15, by - 17, 25, 17, 'wall2')
    for i in range(9):
        box(bx + i, by - 18 - i, 15 - 2 * i if i < 7 else 1, 1, 'wall')
        box(bx + 15 - i, by - 18 - i, 27, 1, 'roof' if i % 3 else 'roof2')
    box(bx + 5, by - 9, 6, 9, 'door'); box(bx + 23, by - 11, 4, 4, 'door'); box(bx + 32, by - 11, 4, 4, 'door')
    box(bx + 46, by - 26, 4, 26, 'wall'); box(bx + 50, by - 26, 5, 26, 'wall2')
    for i, w in enumerate((9, 9, 7, 5, 3)):
        box(bx + 46 + (9 - w) // 2, by - 27 - i, w, 1, 'roof')
    for bxx, byy in ((500, 72), (513, 65), (526, 74)):
        for dx, dy in ((-3, -1), (-2, -2), (-1, -1), (0, 0), (1, -1), (2, -2), (3, -1)):
            px(bxx + dx, byy + dy, 'bird')

    def wheat(x, y, h):
        for i in range(h):
            px(x, y - i, 'st')
        for i in range(5):
            Y = y - h - i * 2
            px(x, Y, 'ear'); px(x, Y - 1, 'ear'); px(x - 1, Y - 1, 'ear'); px(x + 1, Y - 1, 'ear2'); px(x + 1 - 2 * (i % 2), Y, 'ear2')
        px(x, y - h - 10, 'ear')

    for x in range(4, W, 11):
        if rnd.random() < .8:
            wheat(x + rnd.randrange(5), 186, rnd.randrange(8, 15))
    for y in (172, 183):
        box(0, y, W, 3, 'rail'); box(0, y, W, 1, 'post2')
    for x in range(18, W, 62):
        box(x, 164, 6, 36, 'post'); box(x, 164, 2, 36, 'post2'); box(x, 163, 6, 1, 'post2')
    for x in range(0, W, 6):
        if rnd.random() < .85:
            wheat(x + rnd.randrange(5), H, rnd.randrange(3, 15))
    return g


def save(g, path):
    pal = sorted({c for r in g for c in r})
    at = {c: i for i, c in enumerate(pal)}
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    raw = b''.join(b'\0' + bytes(at[c] for c in r) for r in g)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 3, 0, 0, 0))
                     + chunk(b'PLTE', b''.join(bytes.fromhex(c[1:]) for c in pal)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


if __name__ == '__main__':
    img = Path(__file__).resolve().parent.parent / 'img'
    save(draw(DAY), img / 'land-day.png')
    save(draw(EVE), img / 'land-eve.png')
