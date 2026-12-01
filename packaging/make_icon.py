"""Erzeugt packaging/icon.ico (W20-Symbol) mit Pillow – Ergebnis ist eingecheckt.

cd backend && uv run python ../packaging/make_icon.py
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SIZE = 512
OUT = Path(__file__).with_name("icon.ico")


def hexagon(cx: float, cy: float, r: float) -> list[tuple[float, float]]:
    return [
        (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
        for a in range(-90, 270, 60)
    ]


def main() -> None:
    img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = SIZE / 2
    d.polygon(hexagon(c, c, SIZE * 0.47), fill=(185, 28, 28), outline=(252, 165, 165), width=18)
    tri = [(c, SIZE * 0.24), (SIZE * 0.74, SIZE * 0.66), (SIZE * 0.26, SIZE * 0.66)]
    d.polygon(tri, outline=(254, 226, 226), width=16)
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", int(SIZE * 0.17))
    except OSError:
        font = ImageFont.load_default(size=int(SIZE * 0.17))
    d.text((c, SIZE * 0.53), "20", font=font, fill=(254, 226, 226), anchor="mm")
    img.save(OUT, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print(f"geschrieben: {OUT}")


if __name__ == "__main__":
    main()
