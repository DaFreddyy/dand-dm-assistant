"""Schadensarten aus Text erkennen (deutsch und englisch).

Für Resistenzen, Immunitäten und Anfälligkeiten aus Stat-Blöcken („Blitz, Hieb, Stich, Wucht“,
„Gift; Vergiftet“, „fire, cold“). Gesucht wird am Wortanfang, „Vergiftet“ zählt also nicht;
den englischen Zustand „Poisoned“ nehmen wir vorher heraus.
"""

import re

# Schlüssel = Enum-Wert, Werte = Wortstämme (am Wortanfang gesucht)
DAMAGE_STEMS: dict[str, tuple[str, ...]] = {
    "acid": ("säure", "acid"),
    "bludgeoning": ("wucht", "bludgeoning"),
    "cold": ("kälte", "cold"),
    "fire": ("feuer", "fire"),
    "force": ("energie", "force"),
    "lightning": ("blitz", "lightning"),
    "necrotic": ("nekrotisch", "necrotic"),
    "piercing": ("stich", "piercing"),
    "poison": ("gift", "poison"),
    "psychic": ("psychisch", "psychic"),
    "radiant": ("gleißend", "radiant"),
    "slashing": ("hieb", "slashing"),
    "thunder": ("schall", "thunder"),
}
DAMAGE_TYPES = tuple(DAMAGE_STEMS)

_PATTERNS = {
    key: re.compile(r"(?<![a-zäöüß])(?:" + "|".join(stems) + ")", re.IGNORECASE)
    for key, stems in DAMAGE_STEMS.items()
}


def parse_damage_types(text: object) -> list[str]:
    """Alle Schadensarten in einem Text, in fester Reihenfolge, ohne Zustände hinter „;“."""
    if isinstance(text, list):
        text = ", ".join(str(t) for t in text)
    if not isinstance(text, str) or not text.strip():
        return []
    damage_part = re.sub(r"\bpoisoned\b", "", text, flags=re.IGNORECASE)
    return [key for key, pattern in _PATTERNS.items() if pattern.search(damage_part)]


# Abschnitte in „key_bonuses“ (SRD-Import: „Resistenzen Feuer · Immunitäten Gift; Vergiftet“)
LABELS = {
    "damage_resistances": ("resistenz", "resistance"),
    "damage_immunities": ("immunität", "immunity", "immunities"),
    "damage_vulnerabilities": ("anfälligkeit", "vulnerabilit"),
}


def from_key_bonuses(text: str | None) -> dict[str, list[str]]:
    """Resistenzen usw. aus den Boni-Zeilen eines Stat-Blocks (Abschnitte getrennt mit „·“)."""
    out: dict[str, list[str]] = {}
    if not text:
        return out
    for part in re.split(r"\s*[·\n]\s*", text):
        low = part.lower()
        for field, labels in LABELS.items():
            if any(low.startswith(label) for label in labels):
                found = parse_damage_types(part.split(" ", 1)[1] if " " in part else "")
                if found:
                    out[field] = sorted(
                        set(out.get(field, [])) | set(found), key=DAMAGE_TYPES.index
                    )
    return out
