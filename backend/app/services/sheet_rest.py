"""Rast für Charakterbögen (Regeln 2024): was eine kurze bzw. lange Rast zurückgibt.

Gibt jeweils ein neues dict zurück (SQLAlchemy erkennt Änderungen an JSON-Spalten nur bei
neuer Zuweisung). Ohne Bogen bleibt alles unverändert.
"""

from typing import Any


def short_rest(sheet: dict[str, Any] | None) -> dict[str, Any] | None:
    if not sheet:
        return sheet
    out = dict(sheet)
    if out.get("pact"):
        out["pact"] = {**out["pact"], "used": 0}
    out["resources"] = [
        {**r, "used": 0} if r.get("recharge") == "short" else r for r in out.get("resources", [])
    ]
    return out


def long_rest(sheet: dict[str, Any] | None) -> dict[str, Any] | None:
    if not sheet:
        return sheet
    out = dict(sheet)
    out["slots"] = [{**s, "used": 0} for s in out.get("slots", [])]
    if out.get("pact"):
        out["pact"] = {**out["pact"], "used": 0}
    out["resources"] = [
        {**r, "used": 0} if r.get("recharge") in ("short", "long") else r
        for r in out.get("resources", [])
    ]
    out["hit_dice_used"] = 0
    out["exhaustion"] = max(0, int(out.get("exhaustion", 0)) - 1)
    return out
