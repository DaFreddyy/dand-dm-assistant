"""Medienablage: Bilder liegen als Dateien unter data/media/<hash[:2]>/, die DB hält nur Metadaten.

Varianten:
  original  – unverändert, wie hochgeladen
  preview   – max. 1600 px, WebP
  thumb     – max. 256 px, WebP
"""

import hashlib
import io
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import Settings

# Große Karten zulassen (Pillow warnt standardmäßig ab ~89 MP)
Image.MAX_IMAGE_PIXELS = 400_000_000

ALLOWED_FORMATS = {
    "JPEG": ("image/jpeg", "jpg"),
    "PNG": ("image/png", "png"),
    "WEBP": ("image/webp", "webp"),
    "GIF": ("image/gif", "gif"),
}
VARIANT_SIZES = {"preview": 1600, "thumb": 256}
VARIANTS = ("original", *VARIANT_SIZES)


class MediaError(ValueError):
    pass


@dataclass
class StoredImage:
    sha256: str
    mime: str
    ext: str
    width: int
    height: int
    bytes: int


def _base_path(settings: Settings, sha256: str) -> Path:
    return settings.media_dir / sha256[:2] / sha256


def variant_path(settings: Settings, sha256: str, ext: str, variant: str) -> Path:
    base = _base_path(settings, sha256)
    if variant == "original":
        return base.with_name(f"{sha256}.{ext}")
    return base.with_name(f"{sha256}_{variant}.webp")


def store_image(settings: Settings, data: bytes) -> StoredImage:
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise MediaError(f"Datei größer als {settings.max_upload_mb} MB")
    try:
        img = Image.open(io.BytesIO(data))
        img.verify()  # erkennt kaputte/manipulierte Dateien
        img = Image.open(io.BytesIO(data))
    except (UnidentifiedImageError, OSError) as exc:
        raise MediaError("Keine gültige Bilddatei") from exc

    if img.format not in ALLOWED_FORMATS:
        raise MediaError(f"Bildformat {img.format} wird nicht unterstützt")
    mime, ext = ALLOWED_FORMATS[img.format]

    sha256 = hashlib.sha256(data).hexdigest()
    original = variant_path(settings, sha256, ext, "original")
    original.parent.mkdir(parents=True, exist_ok=True)
    if not original.exists():
        original.write_bytes(data)

    img = ImageOps.exif_transpose(img)  # Handyfotos richtig drehen
    width, height = img.size
    for variant, size in VARIANT_SIZES.items():
        target = variant_path(settings, sha256, ext, variant)
        if target.exists():
            continue
        copy = img.copy()
        if copy.mode not in ("RGB", "RGBA"):
            copy = copy.convert("RGBA")
        copy.thumbnail((size, size), Image.Resampling.LANCZOS)
        copy.save(target, "WEBP", quality=85)

    return StoredImage(sha256, mime, ext, width, height, len(data))
