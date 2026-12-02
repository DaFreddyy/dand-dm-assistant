"""In-Game-Daten sind Freitext („15. Mirtul 1492 TZ“, „3.4.1210“, „Tag 12“).

Für die Zeitleiste wird daraus ein sortierbarer Schlüssel Jahr·10000 + Monat·100 + Tag
abgeleitet. Erkannt werden Zahlen-Daten (T.M.J) sowie Monatsnamen des gregorianischen
Kalenders (deutsch/englisch) und des Harptos-Kalenders. Was nicht erkannt wird, landet
in der Zeitleiste unter „Ohne erkennbares Datum“ – nichts geht verloren.
"""

import re
import unicodedata

_MONTHS = [
    # gregorianisch (de/en, auch abgekürzt) – Index = Monat
    ("januar", "jaenner", "jan", "january"),
    ("februar", "feb", "february"),
    ("maerz", "marz", "mar", "march", "mrz"),
    ("april", "apr"),
    ("mai", "may"),
    ("juni", "jun", "june"),
    ("juli", "jul", "july"),
    ("august", "aug"),
    ("september", "sep", "sept"),
    ("oktober", "okt", "october", "oct"),
    ("november", "nov"),
    ("dezember", "dez", "december", "dec"),
]
_HARPTOS = [
    ("hammer", "tiefwinter", "deepwinter"),
    ("alturiak",),
    ("ches",),
    ("tarsakh",),
    ("mirtul",),
    ("kythorn",),
    ("flamerule", "flammenregel"),
    ("eleasis",),
    ("eleint",),
    ("marpenoth",),
    ("uktar",),
    ("nightal", "nachtal"),
]
MONTH_NAMES: dict[str, int] = {}
for table in (_MONTHS, _HARPTOS):
    for index, names in enumerate(table, start=1):
        for name in names:
            MONTH_NAMES[name] = index

_NUMERIC = re.compile(r"(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{1,5})(?!\d)")
_TOKEN = re.compile(r"\d+|[^\W\d_]+")


def _fold(word: str) -> str:
    word = word.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    return unicodedata.normalize("NFKD", word).encode("ascii", "ignore").decode()


def date_key(value: str | None) -> int | None:
    """Sortierschlüssel JJJJJMMTT (fehlende Teile = 0) oder None, wenn nichts erkennbar ist."""
    if not value or not value.strip():
        return None
    m = _NUMERIC.search(value)
    if m:
        day, month, year = (int(g) for g in m.groups())
        if 1 <= month <= 12 and 1 <= day <= 31:
            return year * 10000 + month * 100 + day

    month = 0
    numbers: list[int] = []
    for token in _TOKEN.findall(value):
        if token.isdigit():
            numbers.append(int(token))
        elif not month:
            month = MONTH_NAMES.get(_fold(token), 0)
    if not numbers and not month:
        return None

    year = 0
    day = 0
    for n in numbers:
        if n > 31 and not year:
            year = n
        elif n <= 31 and not day:
            day = n
        elif not year:
            year = n
    if not month and not year and day and len(numbers) == 1:
        # „Tag 12“ – nur ein Tageszähler ohne Monat/Jahr
        return day
    return year * 10000 + month * 100 + day
