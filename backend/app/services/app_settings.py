"""App-weite Einstellungen in `<Datenordner>/einstellungen.json` (nicht in der DB, damit sie
auch ohne Kampagne und vor Migrationen lesbar sind). Schlüssel: `check_updates_on_start`,
`backup_folder`. Unbekannte Schlüssel bleiben erhalten."""

import json
from pathlib import Path
from typing import Any

from app.config import Settings


def _settings_file(settings: Settings) -> Path:
    return settings.data_dir / "einstellungen.json"


def read_app_settings(settings: Settings) -> dict[str, Any]:
    try:
        data = json.loads(_settings_file(settings).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def write_app_settings(settings: Settings, values: dict[str, Any]) -> dict[str, Any]:
    data = read_app_settings(settings) | values
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    _settings_file(settings).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return data
