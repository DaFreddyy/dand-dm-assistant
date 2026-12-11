# PyInstaller-Spezifikation: baut eine einzelne DM-Assistent(.exe) mit Backend + Frontend.
# Aufruf (aus dem Repo-Wurzelverzeichnis, Frontend vorher bauen):
#   cd frontend && pnpm build && cd ..
#   cd backend && uv sync --extra desktop --group build
#   uv run pyinstaller ../packaging/dm-assistent.spec --distpath ../dist --workpath ../build --noconfirm
# ruff: noqa
from pathlib import Path

from PyInstaller.utils.hooks import collect_submodules, copy_metadata

ROOT = Path(SPECPATH).parent
BACKEND = ROOT / "backend"
DIST = ROOT / "frontend" / "dist"

if not (DIST / "index.html").exists():
    raise SystemExit("Frontend fehlt – zuerst 'pnpm build' im Ordner frontend ausführen")

a = Analysis(
    [str(ROOT / "packaging" / "launcher.py")],
    pathex=[str(BACKEND)],
    datas=[
        (str(DIST), "frontend_dist"),
        (str(BACKEND / "alembic"), "alembic"),
        (str(BACKEND / "alembic.ini"), "."),
        *copy_metadata("dm-assistant"),
    ],
    hiddenimports=[
        *collect_submodules("app"),
        *collect_submodules("uvicorn"),
        "sqlalchemy.dialects.sqlite",
        "logging.config",
        "certifi",  # Ausweich-Zertifikate für die Update-Prüfung
    ],
    excludes=["tkinter", "pytest"],
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="DM-Assistent",
    console=False,  # kein schwarzes Konsolenfenster
    icon=str(ROOT / "packaging" / "icon.ico"),
    upx=False,  # UPX erhöht Virenscanner-Fehlalarme
)
