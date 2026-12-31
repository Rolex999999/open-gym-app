"""Draws Photo Gym's icons: a tilted dumbbell. Run: python scripts/draw-icon.py"""
from PIL import Image, ImageDraw

CORAL = (196, 54, 10, 255)
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
FOLDER = "assets/images/"
BIG = 2048


def draw(share, back=CLEAR):
    """`share` is how much of the picture's width the dumbbell's length takes."""
    layer = Image.new("RGBA", (BIG, BIG), (255, 255, 255, 0))
    pen = ImageDraw.Draw(layer)
    middle, unit = BIG / 2, BIG * share / 586

    def bar(x, width, height):
        w, h = unit * width / 2, unit * height / 2
        at = middle + unit * x
        pen.rounded_rectangle([at - w, middle - h, at + w, middle + h], radius=min(w, h) * 0.66, fill=WHITE)

    bar(0, 330, 62)
    for side in (-1, 1):
        bar(side * 165, 84, 340)
        bar(side * 258, 70, 210)
    return Image.alpha_composite(Image.new("RGBA", (BIG, BIG), back), layer.rotate(45, Image.BICUBIC))


def save(image, name, size):
    image.resize((size, size), Image.LANCZOS).save(FOLDER + name, optimize=True)


save(draw(0.62, back=CORAL), "icon.png", 1024)
# Android may cut away everything outside the middle two thirds.
save(draw(0.46), "android-icon-foreground.png", 512)
save(Image.new("RGBA", (BIG, BIG), CORAL), "android-icon-background.png", 512)
save(draw(0.46), "android-icon-monochrome.png", 432)
save(draw(0.9), "splash-icon.png", 228)
