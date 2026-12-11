"""Wo ein NPC zu finden ist (Nutzbarkeit Phase 6): alles steht unter „Anzutreffen“ am Ort.

Der frühere Wohnort (`npcs.home_location_id`) wird dort ein Eintrag „wohnt hier“ – auch wenn
ältere Dateien (Abenteuer-Import) oder Aufrufe ihn noch setzen.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import NPC, LocationNPC

HOME_ROLE = "wohnt hier"


def ensure_home_presence(session: Session, npc: NPC) -> bool:
    """Legt für den Wohnort einen Eintrag „wohnt hier“ an, falls es für Ort und NPC noch keinen
    gibt. True, wenn einer angelegt wurde."""
    loc_id = npc.home_location_id
    if loc_id is None or npc.id is None:
        return False
    exists = session.scalar(
        select(LocationNPC.id).where(
            LocationNPC.location_id == loc_id, LocationNPC.npc_id == npc.id
        )
    )
    if exists is not None:
        return False
    last = session.scalar(
        select(func.max(LocationNPC.sort_order)).where(LocationNPC.location_id == loc_id)
    )
    session.add(
        LocationNPC(
            location_id=loc_id,
            npc_id=npc.id,
            role=HOME_ROLE,
            count=1,
            sort_order=0 if last is None else last + 1,
        )
    )
    return True
