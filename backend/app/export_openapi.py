"""Schreibt das OpenAPI-Schema nach stdout – Grundlage für den generierten Frontend-Client."""

import json
import sys
import tempfile
from pathlib import Path

from app.config import Settings
from app.main import create_app

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        app = create_app(Settings(data_dir=Path(tmp), frontend_dist=Path(tmp) / "none"))
        json.dump(app.openapi(), sys.stdout, indent=2, ensure_ascii=False)
