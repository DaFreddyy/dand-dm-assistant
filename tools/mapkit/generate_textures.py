"""Erzeugt die Untergrund-Texturen für den Kartenbau (eigene Werke, frei von fremden Rechten).

Alle Texturen sind nahtlos kachelbar (periodisches Rauschen über FFT, Voronoi mit
Umlauf-Abstand) und deterministisch (fester Seed je Textur). Ausgabe als WebP nach
`frontend/src/assets/mapkit/terrain/`.

    uv run --with numpy --with pillow python tools/mapkit/generate_textures.py

Stil: Draufsicht wie auf einer gemalten Battlemap; Farben gedämpft, damit Figuren,
Wände und Objekte darüber gut lesbar bleiben. Ein Feld (1,5 m) entspricht 70 px in der
App; eine Kachel mit 256 px deckt also gut 3,5 Felder ab – Wiederholungen fallen kaum auf.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SIZE = 256
OUT = Path(__file__).resolve().parents[2] / "frontend" / "src" / "assets" / "mapkit" / "terrain"


# ------------------------------------------------------------------ Bausteine


def rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def noise(r: np.random.Generator, scale: float, size: int = SIZE) -> np.ndarray:
    """Periodisches Rauschen (0..1): weißes Rauschen, im Frequenzraum weichgezeichnet."""
    white = r.standard_normal((size, size))
    fy = np.fft.fftfreq(size)[:, None]
    fx = np.fft.fftfreq(size)[None, :]
    f2 = fx**2 + fy**2
    sigma = 1.0 / max(scale, 1e-6)
    spectrum = np.fft.fft2(white) * np.exp(-f2 / (2 * (sigma / 2) ** 2))
    out = np.real(np.fft.ifft2(spectrum))
    out -= out.min()
    return out / (out.max() or 1)


def fractal(r: np.random.Generator, base: float, octaves: int = 4, gain: float = 0.5) -> np.ndarray:
    total = np.zeros((SIZE, SIZE))
    amp, norm = 1.0, 0.0
    for i in range(octaves):
        total += amp * noise(r, base / (2**i))
        norm += amp
        amp *= gain
    return total / norm


def stretched(r: np.random.Generator, sx: float, sy: float) -> np.ndarray:
    """Periodisches Rauschen, in x und y unterschiedlich fein (Holzmaserung, Wellen)."""
    white = r.standard_normal((SIZE, SIZE))
    fy = np.fft.fftfreq(SIZE)[:, None]
    fx = np.fft.fftfreq(SIZE)[None, :]
    spectrum = np.fft.fft2(white) * np.exp(-((fx * sx) ** 2 + (fy * sy) ** 2) * 2)
    out = np.real(np.fft.ifft2(spectrum))
    out -= out.min()
    return out / (out.max() or 1)


def voronoi(r: np.random.Generator, n: int, jitter_points: np.ndarray | None = None):
    """Periodisches Voronoi: (Abstand zum nächsten, zum zweitnächsten Punkt, Zellindex)."""
    pts = jitter_points if jitter_points is not None else r.random((n, 2)) * SIZE
    yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    d1 = np.full((SIZE, SIZE), np.inf)
    d2 = np.full((SIZE, SIZE), np.inf)
    idx = np.zeros((SIZE, SIZE), dtype=int)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(xx - px)
        dy = np.abs(yy - py)
        dx = np.minimum(dx, SIZE - dx)
        dy = np.minimum(dy, SIZE - dy)
        d = np.sqrt(dx**2 + dy**2)
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d))
        idx = np.where(closer, i, idx)
        d1 = np.where(closer, d, d1)
    return d1, d2, idx


def grid_points(r: np.random.Generator, per_side: int, jitter: float) -> np.ndarray:
    """Punkte auf einem Gitter mit Zufallsversatz – gleichmäßigere Steine als reiner Zufall."""
    step = SIZE / per_side
    pts = []
    for gy in range(per_side):
        for gx in range(per_side):
            pts.append(
                (
                    (gx + 0.5 + (r.random() - 0.5) * jitter) * step,
                    (gy + 0.5 + (r.random() - 0.5) * jitter) * step,
                )
            )
    return np.array(pts) % SIZE


def colorize(values: np.ndarray, stops: list[tuple[float, tuple[int, int, int]]]) -> np.ndarray:
    """Werte 0..1 über Farbstopps in RGB umsetzen."""
    v = np.clip(values, 0, 1)
    out = np.zeros((*v.shape, 3))
    xs = [s[0] for s in stops]
    for c in range(3):
        out[..., c] = np.interp(v, xs, [s[1][c] for s in stops])
    return out


def shade(rgb: np.ndarray, factor: np.ndarray) -> np.ndarray:
    return np.clip(rgb * factor[..., None], 0, 255)


def blend(a: np.ndarray, b: np.ndarray, mask: np.ndarray) -> np.ndarray:
    m = np.clip(mask, 0, 1)[..., None]
    return a * (1 - m) + b * m


def relief(height: np.ndarray, strength: float = 1.0) -> np.ndarray:
    """Einfaches Licht von links oben aus einer Höhenkarte (periodisch)."""
    gx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    gy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    light = -(gx + gy) * strength
    return 1 + np.clip(light, -0.6, 0.6)


def speckle(r: np.random.Generator, rgb: np.ndarray, amount: float, density: float) -> np.ndarray:
    mask = r.random((SIZE, SIZE)) < density
    factor = 1 + (r.random((SIZE, SIZE)) - 0.5) * 2 * amount
    return np.where(mask[..., None], np.clip(rgb * factor[..., None], 0, 255), rgb)


def save(name: str, rgb: np.ndarray) -> None:
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    # minimal weichzeichnen gegen Treppchen – nahtlos über 3×3-Kachel und Ausschnitt
    big = Image.new("RGB", (SIZE * 3, SIZE * 3))
    for i in range(3):
        for j in range(3):
            big.paste(img, (i * SIZE, j * SIZE))
    big = big.filter(ImageFilter.GaussianBlur(0.6))
    img = big.crop((SIZE, SIZE, SIZE * 2, SIZE * 2))
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)


# ------------------------------------------------------------------ Texturen


def stone_floor() -> np.ndarray:
    """Unregelmäßige Steinplatten mit Fugen (Dungeon, Burg)."""
    r = rng(11)
    d1, d2, idx = voronoi(r, 0, grid_points(r, 4, 0.7))
    edge = d2 - d1
    tone = r.random(idx.max() + 1)[idx] * 0.18
    base = fractal(r, 40) * 0.35 + tone + 0.45
    rgb = colorize(base, [(0, (70, 70, 72)), (0.6, (122, 120, 115)), (1, (160, 156, 148))])
    rgb = shade(rgb, relief(fractal(r, 6, 3), 3))
    mortar = np.clip(1 - edge / 4.5, 0, 1)
    rgb = blend(rgb, np.full_like(rgb, 42), mortar)
    rgb = shade(rgb, 1 - 0.25 * np.clip(1 - edge / 9, 0, 1))  # Kanten leicht abgesenkt
    return speckle(r, rgb, 0.12, 0.05)


def tiles() -> np.ndarray:
    """Regelmäßige Fliesen (Tempel, Palast)."""
    r = rng(12)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n = 4
    step = SIZE // n
    cell = (yy // step) * n + (xx // step)
    tone = r.random(n * n)[cell] * 0.15
    base = fractal(r, 50) * 0.2 + tone + 0.55
    rgb = colorize(base, [(0, (120, 108, 92)), (1, (196, 184, 160))])
    gx = np.minimum(xx % step, step - xx % step)
    gy = np.minimum(yy % step, step - yy % step)
    grout = np.clip(1 - np.minimum(gx, gy) / 3, 0, 1)
    rgb = blend(rgb, np.full_like(rgb, 70), grout)
    bevel = np.clip(1 - np.minimum(gx, gy) / 7, 0, 1)
    return shade(rgb, 1 - 0.12 * bevel + 0.05 * fractal(r, 8, 2))


def wood_planks() -> np.ndarray:
    """Holzdielen waagerecht mit Maserung und versetzten Stößen (Taverne, Haus, Schiff)."""
    r = rng(13)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    plank_h = 32
    row = yy // plank_h
    grain = stretched(r, 6, 120)
    rings = np.sin((grain * 18 + yy / 3.5) * 1.0) * 0.5 + 0.5
    rgb = np.zeros((SIZE, SIZE, 3))
    tone = np.zeros((SIZE, SIZE))
    seam = np.zeros((SIZE, SIZE))
    for rw in range(SIZE // plank_h):
        offset = int(r.integers(0, SIZE))
        length = int(r.choice([128, 256]))
        sel = row == rw
        local = (xx + offset) % length
        tone[sel] = (r.random() * 0.25)
        # Stöße: senkrechte Fugen
        seam[sel] = np.maximum(seam[sel], (np.minimum(local, length - local) < 1.5)[sel] * 1.0)
        # je Brett unterschiedlich getönt
        sub = (((xx + offset) // length) * 7 + rw) % 5
        tone[sel] += (sub[sel] / 5) * 0.1
    base = 0.35 + rings * 0.25 + tone + fractal(r, 30, 3) * 0.15
    rgb = colorize(base, [(0, (74, 46, 26)), (0.5, (122, 82, 48)), (1, (168, 120, 74))])
    edge_y = np.minimum(yy % plank_h, plank_h - yy % plank_h)
    gap = np.clip(1 - edge_y / 1.6, 0, 1)
    rgb = blend(rgb, np.full_like(rgb, 30), np.maximum(gap, seam * 0.85))
    rgb = shade(rgb, 1 - 0.18 * np.clip(1 - edge_y / 5, 0, 1))
    # Nagelköpfe
    for rw in range(SIZE // plank_h):
        for x in range(8, SIZE, 64):
            cy, cx = rw * plank_h + plank_h // 2, (x + rw * 23) % SIZE
            m = (np.minimum(np.abs(xx - cx), SIZE - np.abs(xx - cx)) ** 2 + (yy - cy) ** 2) < 3
            rgb[m] = (55, 42, 32)
    return rgb


def dirt() -> np.ndarray:
    r = rng(14)
    base = fractal(r, 60, 5)
    rgb = colorize(base, [(0, (78, 58, 40)), (0.5, (112, 86, 60)), (1, (146, 116, 84))])
    rgb = shade(rgb, relief(fractal(r, 4, 3), 2.5))
    pebbles = noise(r, 2.5) > 0.78
    rgb = np.where(pebbles[..., None], shade(rgb, np.full((SIZE, SIZE), 1.25)), rgb)
    return speckle(r, rgb, 0.18, 0.15)


def _blades(r: np.random.Generator, rgb: np.ndarray, count: int, color, length=(4, 9)):
    """Kurze Halme/Striche, periodisch über den Rand fortgesetzt."""
    out = rgb.copy()
    for _ in range(count):
        x, y = r.random() * SIZE, r.random() * SIZE
        ang = -np.pi / 2 + (r.random() - 0.5) * 1.2
        ln = r.uniform(*length)
        shade_f = r.uniform(0.75, 1.3)
        for t in np.linspace(0, ln, int(ln * 2)):
            px = int(x + np.cos(ang) * t) % SIZE
            py = int(y + np.sin(ang) * t) % SIZE
            out[py, px] = np.clip(np.array(color) * shade_f, 0, 255)
    return out


def grass() -> np.ndarray:
    r = rng(15)
    base = fractal(r, 70, 5)
    rgb = colorize(base, [(0, (52, 82, 38)), (0.5, (78, 112, 50)), (1, (112, 140, 66))])
    rgb = shade(rgb, relief(fractal(r, 5, 3), 1.8))
    rgb = _blades(r, rgb, 1400, (98, 136, 60))
    rgb = _blades(r, rgb, 700, (60, 92, 40))
    flowers = r.random((SIZE, SIZE)) < 0.0012
    rgb[flowers] = (220, 210, 120)
    return rgb


def tall_grass() -> np.ndarray:
    r = rng(16)
    base = fractal(r, 50, 5)
    rgb = colorize(base, [(0, (40, 66, 30)), (0.5, (66, 98, 42)), (1, (104, 128, 58))])
    rgb = _blades(r, rgb, 2600, (110, 140, 62), (7, 15))
    rgb = _blades(r, rgb, 1800, (46, 74, 32), (6, 13))
    return shade(rgb, 0.92 + 0.16 * fractal(r, 20, 2))


def sand() -> np.ndarray:
    r = rng(17)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    warp = stretched(r, 30, 60) * 18
    ripples = np.sin((yy + warp) / SIZE * 2 * np.pi * 10) * 0.5 + 0.5
    base = 0.45 + fractal(r, 50, 4) * 0.35 + ripples * 0.12
    rgb = colorize(base, [(0, (170, 142, 96)), (0.6, (206, 180, 128)), (1, (228, 206, 156))])
    return speckle(r, rgb, 0.12, 0.25)


def snow() -> np.ndarray:
    r = rng(18)
    base = fractal(r, 70, 4)
    rgb = colorize(base, [(0, (196, 206, 220)), (0.6, (228, 234, 242)), (1, (248, 250, 252))])
    rgb = shade(rgb, relief(fractal(r, 10, 3), 1.5))
    return speckle(r, rgb, 0.04, 0.1)


def ice() -> np.ndarray:
    r = rng(19)
    d1, d2, _ = voronoi(r, 9)
    base = fractal(r, 80, 4)
    rgb = colorize(base, [(0, (128, 170, 196)), (0.6, (172, 206, 224)), (1, (214, 234, 244))])
    cracks = np.clip(1 - (d2 - d1) / 1.8, 0, 1)
    rgb = blend(rgb, np.full_like(rgb, 245), cracks * 0.8)
    streaks = stretched(r, 4, 80) > 0.7
    return np.where(streaks[..., None], shade(rgb, np.full((SIZE, SIZE), 1.08)), rgb)


def mud() -> np.ndarray:
    r = rng(20)
    base = fractal(r, 60, 5)
    rgb = colorize(base, [(0, (52, 40, 28)), (0.5, (78, 60, 40)), (1, (104, 82, 56))])
    rgb = shade(rgb, relief(fractal(r, 8, 3), 2.2))
    puddles = noise(r, 30) > 0.68
    wet = colorize(fractal(r, 20, 2), [(0, (38, 30, 22)), (0.8, (62, 52, 40)), (1, (110, 100, 84))])
    return blend(rgb, wet, puddles * 0.75)


def water_shallow() -> np.ndarray:
    r = rng(21)
    base = fractal(r, 60, 4)
    rgb = colorize(base, [(0, (52, 108, 118)), (0.5, (70, 132, 140)), (1, (98, 160, 160))])
    d1, d2, _ = voronoi(r, 0, grid_points(r, 6, 0.9))
    caustic = np.clip(1 - (d2 - d1) / 3.5, 0, 1) * 0.35
    rgb = blend(rgb, np.full_like(rgb, 196), caustic)
    floor = noise(r, 8) > 0.72  # Kiesel am Grund
    return np.where(floor[..., None], shade(rgb, np.full((SIZE, SIZE), 0.85)), rgb)


def water_deep() -> np.ndarray:
    r = rng(22)
    base = fractal(r, 70, 4)
    rgb = colorize(base, [(0, (18, 46, 78)), (0.5, (28, 66, 102)), (1, (44, 88, 124))])
    waves = stretched(r, 20, 60)
    rgb = blend(rgb, np.full_like(rgb, 120), np.clip((waves - 0.72) * 3, 0, 1) * 0.4)
    return rgb


def lava() -> np.ndarray:
    r = rng(23)
    d1, d2, _ = voronoi(r, 0, grid_points(r, 4, 0.8))
    edge = d2 - d1
    crust = colorize(fractal(r, 20, 4), [(0, (30, 22, 20)), (1, (72, 50, 42))])
    crust = shade(crust, relief(fractal(r, 6, 3), 2.5))
    glow = np.clip(1 - edge / 7, 0, 1) ** 1.4
    hot = colorize(np.clip(glow + fractal(r, 10, 2) * 0.3, 0, 1), [(0, (190, 50, 10)), (0.6, (250, 130, 20)), (1, (255, 220, 90))])
    return blend(crust, hot, glow)


def cave_floor() -> np.ndarray:
    r = rng(24)
    base = fractal(r, 60, 5)
    rgb = colorize(base, [(0, (54, 50, 46)), (0.5, (84, 78, 70)), (1, (112, 104, 92))])
    rgb = shade(rgb, relief(fractal(r, 7, 4), 3.2))
    gravel = noise(r, 2) > 0.8
    rgb = np.where(gravel[..., None], shade(rgb, np.full((SIZE, SIZE), 1.2)), rgb)
    return speckle(r, rgb, 0.15, 0.12)


def rubble() -> np.ndarray:
    r = rng(25)
    d1, d2, idx = voronoi(r, 70)
    edge = d2 - d1
    tone = r.random(idx.max() + 1)[idx]
    stones = colorize(tone * 0.5 + fractal(r, 10, 3) * 0.5, [(0, (84, 80, 74)), (1, (150, 144, 134))])
    stones = shade(stones, 0.72 + 0.4 * np.clip(edge / 9, 0, 1))  # Kanten abgerundet
    stones = shade(stones, relief(fractal(r, 5, 3), 2.5))
    gap = np.clip(1 - edge / 3.5, 0, 1)
    dust = colorize(fractal(r, 30, 3), [(0, (46, 40, 34)), (1, (88, 76, 62))])
    return blend(stones, dust, gap)


def cobblestone() -> np.ndarray:
    r = rng(26)
    d1, d2, idx = voronoi(r, 0, grid_points(r, 8, 0.55))
    edge = d2 - d1
    tone = r.random(idx.max() + 1)[idx]
    stones = colorize(tone * 0.4 + fractal(r, 12, 3) * 0.6, [(0, (96, 92, 86)), (1, (156, 150, 138))])
    stones = shade(stones, 0.78 + 0.32 * np.clip(edge / 10, 0, 1))  # gewölbte Steine
    stones = shade(stones, relief(fractal(r, 6, 3), 1.8))
    gap = np.clip(1 - edge / 3.2, 0, 1)
    return blend(stones, np.full_like(stones, 52), gap)


def carpet() -> np.ndarray:
    r = rng(27)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    p = SIZE / 4
    dx = np.abs(((xx % p) - p / 2)) / (p / 2)
    dy = np.abs(((yy % p) - p / 2)) / (p / 2)
    diamond = dx + dy
    motif = ((diamond > 0.55) & (diamond < 0.7)) | (diamond < 0.15)
    base = 0.5 + fractal(r, 30, 3) * 0.2
    rgb = colorize(base, [(0, (92, 22, 26)), (1, (146, 40, 40))])
    rgb = np.where(motif[..., None], np.array([196, 150, 72]), rgb)
    fibers = stretched(r, 1.5, 1.5)
    return shade(rgb, 0.9 + fibers * 0.2)


def moss() -> np.ndarray:
    r = rng(28)
    stone = stone_floor()
    m = fractal(r, 50, 4)
    green = colorize(fractal(r, 8, 3), [(0, (46, 70, 34)), (1, (96, 124, 58))])
    return blend(stone, green, np.clip((m - 0.42) * 4, 0, 1))


def chasm() -> np.ndarray:
    r = rng(29)
    base = fractal(r, 50, 4)
    rgb = colorize(base, [(0, (6, 6, 8)), (0.7, (18, 16, 20)), (1, (34, 30, 34))])
    return speckle(r, rgb, 0.3, 0.02)


def open_air() -> np.ndarray:
    """Luftraum: Blick in die Tiefe auf das Stockwerk darunter – dunkel mit schwachem Schimmer."""
    r = rng(41)
    base = fractal(r, 60, 3)
    rgb = colorize(base, [(0, (20, 22, 30)), (0.6, (34, 38, 50)), (1, (52, 56, 70))])
    # feines Diagonalraster wie eine Schraffur „hier ist kein Boden“
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    hatch = ((xx + yy) % 32 < 3).astype(float)
    return shade(rgb, 1 + hatch * 0.35)


def forest_floor() -> np.ndarray:
    r = rng(30)
    base = fractal(r, 50, 5)
    rgb = colorize(base, [(0, (58, 48, 30)), (0.5, (82, 70, 42)), (1, (110, 96, 56))])
    out = rgb.copy()
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    leaf_colors = [(140, 92, 40), (118, 110, 44), (96, 70, 34), (150, 120, 60)]
    for _ in range(420):  # Laub: kleine Ellipsen
        cx, cy = r.random() * SIZE, r.random() * SIZE
        a, b = r.uniform(2.5, 5), r.uniform(1.2, 2.4)
        ang = r.random() * np.pi
        dx = (xx - cx + SIZE / 2) % SIZE - SIZE / 2
        dy = (yy - cy + SIZE / 2) % SIZE - SIZE / 2
        u = dx * np.cos(ang) + dy * np.sin(ang)
        v = -dx * np.sin(ang) + dy * np.cos(ang)
        m = (u / a) ** 2 + (v / b) ** 2 < 1
        out[m] = leaf_colors[int(r.integers(0, len(leaf_colors)))]
    return shade(out, relief(fractal(r, 6, 3), 1.5))


def road() -> np.ndarray:
    """Festgefahrene Erde mit Spurrillen und Kies (Wege, Straßen außerhalb der Stadt)."""
    r = rng(31)
    yy, _ = np.mgrid[0:SIZE, 0:SIZE]
    base = fractal(r, 60, 4)
    rgb = colorize(base, [(0, (110, 92, 66)), (0.5, (138, 118, 88)), (1, (166, 146, 112))])
    rgb = shade(rgb, relief(fractal(r, 4, 3), 2.2))
    wobble = stretched(r, 40, 2) * 10
    ruts = (np.sin((yy + wobble) / SIZE * 2 * np.pi * 2) * 0.5 + 0.5) ** 8
    rgb = shade(rgb, 1 - 0.2 * ruts)
    gravel = noise(r, 2) > 0.8
    rgb = np.where(gravel[..., None], shade(rgb, np.full((SIZE, SIZE), 1.22)), rgb)
    return speckle(r, rgb, 0.2, 0.2)


def rock_wall() -> np.ndarray:
    """Massiver Fels (Höhlen- und Dungeonwände, nicht betretbar): dunkel, grob, kantig."""
    r = rng(32)
    d1, d2, idx = voronoi(r, 0, grid_points(r, 5, 0.9))
    edge = d2 - d1
    tone = r.random(idx.max() + 1)[idx] * 0.2
    base = fractal(r, 30, 5) * 0.5 + tone + 0.2
    rgb = colorize(base, [(0, (28, 26, 24)), (0.5, (52, 48, 44)), (1, (78, 72, 64))])
    rgb = shade(rgb, relief(fractal(r, 5, 4), 3.5))
    cracks = np.clip(1 - edge / 2.2, 0, 1)
    rgb = blend(rgb, np.full_like(rgb, 14), cracks * 0.9)
    return speckle(r, rgb, 0.12, 0.08)


TEXTURES = {
    "stone_floor": stone_floor,
    "tiles": tiles,
    "wood_planks": wood_planks,
    "dirt": dirt,
    "grass": grass,
    "tall_grass": tall_grass,
    "sand": sand,
    "snow": snow,
    "ice": ice,
    "mud": mud,
    "water_shallow": water_shallow,
    "water_deep": water_deep,
    "lava": lava,
    "cave_floor": cave_floor,
    "rubble": rubble,
    "cobblestone": cobblestone,
    "carpet": carpet,
    "moss": moss,
    "chasm": chasm,
    "open_air": open_air,
    "forest_floor": forest_floor,
    "road": road,
    "rock_wall": rock_wall,
}


def main() -> None:
    for name, fn in TEXTURES.items():
        save(name, fn())
        print("✓", name)


if __name__ == "__main__":
    main()
