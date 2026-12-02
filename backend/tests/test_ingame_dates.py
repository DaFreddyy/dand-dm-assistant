import pytest

from app.services.ingame_dates import date_key


@pytest.mark.parametrize(
    ("value", "key"),
    [
        ("15. Mirtul 1492 TZ", 14920515),
        ("1492 TZ, 15. Mirtul", 14920515),
        ("3.4.1210", 12100403),
        ("Abend des 3. März 1210", 12100303),
        ("Flammenregel 1492", 14920700),
        ("Nightal 30, 1491 DR", 14911230),
        ("Jahr 1493", 14930000),
        ("Tag 12", 12),
        ("Hammer", 100),
        (None, None),
        ("", None),
        ("Irgendwann im Frühling", None),
    ],
)
def test_date_key(value, key):
    assert date_key(value) == key


def test_order_is_chronological():
    dates = ["1. Ches 1492", "30. Hammer 1492", "Mirtul 1491", "2.1.1492"]
    assert sorted(dates, key=date_key) == [
        "Mirtul 1491",
        "2.1.1492",
        "30. Hammer 1492",
        "1. Ches 1492",
    ]
