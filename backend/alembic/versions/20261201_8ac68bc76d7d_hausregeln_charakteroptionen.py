"""Hausregeln: Kategorien für Charakteroptionen (Klasse, Herkunft, Talent)

Revision ID: 8ac68bc76d7d
Revises: cec7c2def12a
Create Date: 2026-12-01 20:42:11.799190
"""

from collections.abc import Sequence

from alembic import op

revision: str = "8ac68bc76d7d"
down_revision: str | None = "cec7c2def12a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BASE = (
    "condition",
    "action",
    "rule",
    "spell",
    "equipment",
    "magic_item",
    "weapon_mastery",
    "creature",
)
NEW = ("character_class", "origin", "feat")


def _check(categories: tuple[str, ...]) -> str:
    return "category IN (" + ", ".join(f"'{c}'" for c in categories) + ")"


def upgrade() -> None:
    # SQLite kann CHECK-Constraints nicht ändern → Tabelle wird neu aufgebaut
    with op.batch_alter_table("house_rules", recreate="always") as batch_op:
        batch_op.drop_constraint(batch_op.f("ck_house_rules_category"), type_="check")
        batch_op.create_check_constraint("category", _check((*BASE, *NEW, "other")))


def downgrade() -> None:
    op.execute(
        "UPDATE house_rules SET category = 'other' "
        f"WHERE category IN ({', '.join(repr(c) for c in NEW)})"
    )
    with op.batch_alter_table("house_rules", recreate="always") as batch_op:
        batch_op.drop_constraint(batch_op.f("ck_house_rules_category"), type_="check")
        batch_op.create_check_constraint("category", _check((*BASE, "other")))
