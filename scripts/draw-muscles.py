"""Draws the body and its muscles into assets/muscles. Own drawings. Run: python scripts/draw-muscles.py"""
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H, SCALE, DRAW = 160, 420, 2, 8  # Size of the drawing, of the files, and while drawing.
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'muscles')

# Points are (distance from the middle, height). Each shape is drawn on both sides.
BODY = [
    [(0, 50), (9, 50), (10, 62), (25, 70), (41, 75), (46, 90), (40, 110), (35, 135), (31, 158), (34, 180), (39, 202), (39, 222), (0, 226)],
    [(34, 73), (46, 75), (56, 86), (59, 104), (62, 124), (62, 140), (67, 158), (70, 186), (73, 200), (72, 214), (64, 217), (62, 204), (60, 190), (52, 164), (49, 144), (45, 124), (42, 100)],
    [(1, 214), (39, 204), (42, 232), (39, 262), (33, 296), (35, 322), (31, 352), (25, 384), (28, 398), (32, 408), (12, 408), (13, 386), (10, 350), (11, 322), (12, 298), (6, 262), (2, 232)],
]
ARMS = {
    'shoulders': [[(33, 74), (44, 75), (54, 84), (57, 101), (50, 104), (43, 95), (36, 85)]],
    'forearms': [[(51, 143), (61, 141), (66, 158), (68, 187), (61, 188), (54, 164)]],
}
UPPER_ARM = [[(45, 105), (52, 107), (58, 104), (61, 122), (60, 137), (51, 139), (47, 124)]]
FRONT = {
    **ARMS,
    'traps': [[(9, 62), (12, 65), (30, 73), (16, 77), (5, 74)]],
    'chest': [[(2, 84), (14, 79), (31, 80), (40, 94), (37, 106), (24, 114), (9, 113), (2, 107)]],
    'biceps': UPPER_ARM,
    'abs': [
        [(2, 118), (13, 118), (14, 132), (2, 132)],
        [(2, 135), (14, 135), (14, 149), (2, 149)],
        [(2, 152), (14, 152), (15, 167), (2, 167)],
        [(2, 170), (15, 170), (12, 188), (2, 200)],
    ],
    'obliques': [[(18, 119), (36, 110), (33, 134), (29, 158), (32, 180), (19, 190), (18, 150)]],
    'adductors': [[(3, 222), (8, 219), (13, 240), (15, 262), (10, 276), (6, 252)]],
    'quads': [[(12, 224), (22, 208), (36, 208), (40, 232), (37, 262), (31, 290), (24, 294), (15, 288), (17, 258)]],
    'calves': [[(13, 312), (21, 306), (31, 310), (33, 324), (28, 352), (22, 372), (16, 352), (12, 328)]],
}
BACK = {
    **ARMS,
    'traps': [[(1, 58), (8, 62), (30, 73), (17, 86), (9, 104), (1, 122)]],
    'upperBack': [[(20, 88), (33, 78), (40, 96), (38, 106), (24, 108), (12, 110), (13, 100)]],
    'triceps': UPPER_ARM,
    'lats': [[(9, 114), (24, 111), (38, 109), (36, 128), (31, 146), (18, 160), (10, 146), (4, 126)]],
    'lowerBack': [[(1, 132), (7, 146), (16, 163), (18, 182), (10, 188), (1, 190)]],
    'glutes': [[(2, 194), (18, 186), (35, 194), (38, 212), (28, 226), (10, 228), (2, 220)]],
    'adductors': [[(3, 232), (8, 232), (11, 256), (8, 268), (5, 252)]],
    'hamstrings': [[(12, 232), (26, 230), (38, 224), (39, 250), (32, 290), (24, 296), (14, 292), (14, 262)]],
    'calves': [[(12, 312), (21, 304), (32, 311), (34, 326), (28, 350), (21, 358), (14, 350), (11, 328)]],
}


def smooth(points, steps=12):
    """A closed curve through all points (Catmull-Rom)."""
    n, line = len(points), []
    for i in range(n):
        a, b, c, d = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        for s in range(steps):
            t = s / steps
            line.append(tuple(
                0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
                       + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    return line


def mask(shapes, round_=True):
    image = Image.new('L', (W * DRAW, H * DRAW))
    draw = ImageDraw.Draw(image)
    for shape in shapes:
        for side in (-1, 1):
            curve = smooth(shape) if round_ else shape
            draw.polygon([((W / 2 + side * x) * DRAW, y * DRAW) for x, y in curve], fill=255)
    return image


def save(name, alpha):
    small = alpha.resize((W * SCALE, H * SCALE), Image.LANCZOS)
    image = Image.new('RGBA', small.size, (255, 255, 255, 0))
    image.putalpha(small)
    image.save(os.path.join(OUT, f'{name}.png'), optimize=True)


def body():
    image = mask(BODY)
    ImageDraw.Draw(image).ellipse([c * DRAW for c in (W / 2 - 14, 12, W / 2 + 14, 52)], fill=255)
    # Rounds the corners where the parts meet.
    return image.filter(ImageFilter.GaussianBlur(DRAW)).point(lambda v: 255 if v > 127 else 0)


os.makedirs(OUT, exist_ok=True)
whole = body()
for side, muscles in (('front', FRONT), ('back', BACK)):
    parts = {name: ImageChops.multiply(mask(shapes), whole) for name, shapes in muscles.items()}
    every = Image.new('L', whole.size)
    for part in parts.values():
        every = ImageChops.lighter(every, part)
    # The body is lighter than its muscles, so their shapes show in one color.
    save(f'{side}-body', ImageChops.lighter(whole.point(lambda v: v * 45 // 100), every))
    for name, part in parts.items():
        save(f'{side}-{name}', part)
