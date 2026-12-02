"""Phase 5: Beziehungsgraph – wer gehört zu wem, wer kennt wen, wer denkt wie über wen."""

from collections import Counter
from itertools import combinations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import NPC, PC, EntityLink, Faction, Interaction
from app.routers.campaigns import get_campaign_or_404
from app.routers.memory import current_attitudes
from app.schemas import GraphEdge, GraphNode, RelationGraph

router = APIRouter(tags=["graph"])

ATTITUDE_LABELS = {
    "allied": "verbündet",
    "friendly": "freundlich",
    "neutral": "neutral",
    "suspicious": "misstrauisch",
    "hostile": "feindselig",
}


@router.get("/api/campaigns/{campaign_id}/graph", response_model=RelationGraph)
def relation_graph(campaign_id: int, session: Session = Depends(get_session)) -> RelationGraph:
    """Knoten: Spielercharaktere, NPCs, Fraktionen. Kanten: Haltung (NPC → SC),
    Mitgliedschaft (NPC → Fraktion), Begegnungen (gemeinsam erlebt) und Erwähnungen im Text."""
    get_campaign_or_404(campaign_id, session)

    def live(model):
        return session.scalars(
            select(model).where(model.campaign_id == campaign_id, model.deleted_at.is_(None))
        ).all()

    pcs, npcs, factions = live(PC), live(NPC), live(Faction)
    nodes: dict[str, GraphNode] = {}
    for p in pcs:
        nodes[f"pc:{p.id}"] = GraphNode(
            key=f"pc:{p.id}",
            type="pc",
            id=p.id,
            label=p.name,
            subtitle=" · ".join(x for x in (p.species, p.character_class) if x) or None,
            portrait_media_id=p.portrait_media_id,
            inactive=not p.is_active,
        )
    for f in factions:
        nodes[f"faction:{f.id}"] = GraphNode(
            key=f"faction:{f.id}",
            type="faction",
            id=f.id,
            label=f.name,
            subtitle="Fraktion",
            portrait_media_id=f.emblem_media_id,
        )
    for n in npcs:
        nodes[f"npc:{n.id}"] = GraphNode(
            key=f"npc:{n.id}",
            type="npc",
            id=n.id,
            label=n.name,
            subtitle=n.title,
            portrait_media_id=n.portrait_media_id,
            inactive=n.status in ("dead", "missing"),
        )

    edges: list[GraphEdge] = []

    # Mitgliedschaft
    for n in npcs:
        if n.faction_id and f"faction:{n.faction_id}" in nodes:
            edges.append(
                GraphEdge(source=f"npc:{n.id}", target=f"faction:{n.faction_id}", kind="member")
            )

    # Haltungen (jeweils der aktuelle Stand)
    for a in current_attitudes(campaign_id, session=session):
        npc_key = f"npc:{a.npc_id}"
        if npc_key not in nodes:
            continue
        if a.pc_id is None:
            nodes[npc_key].group_attitude = a.attitude
        elif f"pc:{a.pc_id}" in nodes:
            edges.append(
                GraphEdge(
                    source=npc_key,
                    target=f"pc:{a.pc_id}",
                    kind="attitude",
                    attitude=a.attitude,
                    label=ATTITUDE_LABELS.get(a.attitude),
                )
            )

    # Begegnungen: wer war gemeinsam dabei (ganze Gruppe = alle aktiven SC)
    active_pcs = [p.id for p in pcs if p.is_active]
    met: Counter[tuple[str, str]] = Counter()
    interactions = session.scalars(
        select(Interaction).where(
            Interaction.campaign_id == campaign_id, Interaction.deleted_at.is_(None)
        )
    )
    for i in interactions:
        pc_ids = set(active_pcs) if i.whole_party else set()
        pc_ids |= {p.id for p in i.pcs}
        members = sorted(
            {f"npc:{n.id}" for n in i.npcs} | {f"pc:{p}" for p in pc_ids}, key=_sort_key
        )
        members = [m for m in members if m in nodes]
        for a, b in combinations(members, 2):
            if a.startswith("pc:") and b.startswith("pc:"):
                continue  # dass SC gemeinsam reisen, ist keine Information
            met[(a, b)] += 1
    for (a, b), count in met.items():
        edges.append(
            GraphEdge(
                source=a,
                target=b,
                kind="met",
                count=count,
                label=f"{count} Begegnung" + ("en" if count != 1 else ""),
            )
        )

    # Erwähnungen in Texten zwischen Charakteren und Fraktionen
    mentions: Counter[tuple[str, str]] = Counter()
    links = session.execute(
        select(
            EntityLink.source_type,
            EntityLink.source_id,
            EntityLink.target_type,
            EntityLink.target_id,
        )
        .where(EntityLink.campaign_id == campaign_id)
        .distinct()
    )
    for st, si, tt, ti in links:
        a, b = f"{st}:{si}", f"{tt}:{ti}"
        if a != b and a in nodes and b in nodes:
            mentions[(a, b)] += 1
    for (a, b), count in mentions.items():
        edges.append(GraphEdge(source=a, target=b, kind="mention", count=count, label="erwähnt"))

    order = {"pc": 0, "npc": 1, "faction": 2}
    return RelationGraph(
        nodes=sorted(nodes.values(), key=lambda n: (order[n.type], n.label.lower())), edges=edges
    )


def _sort_key(key: str) -> tuple[int, int]:
    kind, ident = key.split(":")
    return (0 if kind == "pc" else 1, int(ident))
