"""Phase 4: Abenteuer, Szenen, Quests, Belohnungen und „Sitzung abschließen“."""

import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adventure_format import AdventureFile, AdventureImportResult
from app.config import Settings, get_settings
from app.db import get_session
from app.models import (
    NPC,
    PC,
    Adventure,
    AdventureFaction,
    AdventureHook,
    Faction,
    GameMap,
    GameSession,
    Location,
    Quest,
    QuestUpdate,
    Reward,
    Scene,
    SceneBranch,
    SceneNPC,
)
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    AdventureCreate,
    AdventureExportInfo,
    AdventureOut,
    AdventureStatus,
    AdventureUpdate,
    LongRestOut,
    LongRestPc,
    QuestCreate,
    QuestOut,
    QuestStatus,
    QuestUpdateIn,
    QuickNoteIn,
    RewardCreate,
    RewardOut,
    RewardUpdate,
    SceneCreate,
    SceneOut,
    SceneStatus,
    SceneUpdate,
    SessionCloseIn,
    SessionCloseOut,
    SessionOut,
)
from app.schemas import (
    QuestUpdate as QuestPatch,
)
from app.services import adventure_export, adventure_import, crud, sheet_rest
from app.services.backup import backup_database

router = APIRouter(tags=["adventures"])
UNPROCESSABLE = status.HTTP_422_UNPROCESSABLE_CONTENT


def check_ref(session: Session, model, campaign_id: int, obj_id: int | None, label: str) -> None:
    if obj_id is None:
        return
    obj = session.get(model, obj_id)
    deleted = getattr(obj, "deleted_at", None) is not None
    if obj is None or obj.campaign_id != campaign_id or deleted:
        raise HTTPException(UNPROCESSABLE, f"{label} nicht gefunden")


def check_refs(session: Session, campaign_id: int, values: dict) -> None:
    for key, model, label in (
        ("location_id", Location, "Ort"),
        ("map_id", GameMap, "Karte"),
        ("played_session_id", GameSession, "Sitzung"),
        ("adventure_id", Adventure, "Abenteuer"),
        ("giver_npc_id", NPC, "Auftraggeber"),
        ("started_session_id", GameSession, "Sitzung"),
        ("ended_session_id", GameSession, "Sitzung"),
        ("scene_id", Scene, "Szene"),
        ("quest_id", Quest, "Quest"),
        ("given_to_pc_id", PC, "Spielercharakter"),
        ("given_session_id", GameSession, "Sitzung"),
    ):
        if key in values:
            check_ref(session, model, campaign_id, values[key], label)


# ------------------------------------------------------------------ Abenteuer


def _set_hooks_and_factions(
    session: Session, adv: Adventure, campaign_id: int, values: dict
) -> None:
    if "hooks" in values:
        hooks = values.pop("hooks")
        for h in hooks:
            check_ref(session, PC, campaign_id, h.get("pc_id"), "Spielercharakter")
        adv.hooks = [AdventureHook(sort_order=i, **h) for i, h in enumerate(hooks)]
    if "factions" in values:
        factions = {f["faction_id"]: f for f in values.pop("factions")}  # doppelte: letzte gewinnt
        for fid in factions:
            check_ref(session, Faction, campaign_id, fid, "Fraktion")
        adv.factions = [AdventureFaction(**f) for f in factions.values()]


@router.get("/api/campaigns/{campaign_id}/adventures", response_model=list[AdventureOut])
def list_adventures(
    campaign_id: int,
    adventure_status: AdventureStatus | None = None,
    session: Session = Depends(get_session),
) -> list[Adventure]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Adventure).where(
        Adventure.campaign_id == campaign_id, Adventure.deleted_at.is_(None)
    )
    if adventure_status:
        stmt = stmt.where(Adventure.status == adventure_status)
    return list(session.scalars(stmt.order_by(Adventure.created_at)))


@router.post(
    "/api/campaigns/{campaign_id}/adventures",
    response_model=AdventureOut,
    status_code=status.HTTP_201_CREATED,
)
def create_adventure(
    campaign_id: int, body: AdventureCreate, session: Session = Depends(get_session)
) -> Adventure:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    adv = Adventure(campaign_id=campaign_id)
    _set_hooks_and_factions(session, adv, campaign_id, values)
    crud.apply(adv, values)
    session.add(adv)
    session.commit()
    return adv


@router.get("/api/adventures/{adventure_id}", response_model=AdventureOut)
def get_adventure(adventure_id: int, session: Session = Depends(get_session)) -> Adventure:
    return crud.get_or_404(session, Adventure, adventure_id)


@router.patch("/api/adventures/{adventure_id}", response_model=AdventureOut)
def update_adventure(
    adventure_id: int, body: AdventureUpdate, session: Session = Depends(get_session)
) -> Adventure:
    adv = crud.get_or_404(session, Adventure, adventure_id)
    values = crud.patch_values(body, {"title", "status", "hooks", "factions"})
    _set_hooks_and_factions(session, adv, adv.campaign_id, values)
    crud.apply(adv, values)
    session.commit()
    return adv


@router.delete("/api/adventures/{adventure_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_adventure(adventure_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Adventure, adventure_id))


@router.post("/api/adventures/{adventure_id}/restore", response_model=AdventureOut)
def restore_adventure(adventure_id: int, session: Session = Depends(get_session)) -> Adventure:
    adv = crud.get_or_404(session, Adventure, adventure_id, deleted=True)
    crud.restore(session, adv)
    return adv


# ------------------------------------------------------------------ Szenen


def _set_participants_and_branches(
    session: Session, scene: Scene, campaign_id: int, values: dict
) -> None:
    if "participants" in values:
        parts = {p["npc_id"]: p for p in values.pop("participants")}
        for npc_id in parts:
            check_ref(session, NPC, campaign_id, npc_id, "NPC")
        scene.participants = [SceneNPC(**p) for p in parts.values()]
    if "branches" in values:
        branches = values.pop("branches")
        for b in branches:
            target = b.get("to_scene_id")
            if target is not None:
                other = session.get(Scene, target)
                if other is None or other.adventure_id != scene.adventure_id:
                    raise HTTPException(UNPROCESSABLE, "Zielszene gehört nicht zum Abenteuer")
        scene.branches = [SceneBranch(**b) for b in branches]


@router.get("/api/adventures/{adventure_id}/scenes", response_model=list[SceneOut])
def list_scenes(adventure_id: int, session: Session = Depends(get_session)) -> list[Scene]:
    crud.get_or_404(session, Adventure, adventure_id)
    stmt = (
        select(Scene)
        .where(Scene.adventure_id == adventure_id, Scene.deleted_at.is_(None))
        .order_by(Scene.sort_order, Scene.id)
    )
    return list(session.scalars(stmt))


@router.get("/api/campaigns/{campaign_id}/scenes", response_model=list[SceneOut])
def list_campaign_scenes(
    campaign_id: int,
    scene_status: SceneStatus | None = None,
    session: Session = Depends(get_session),
) -> list[Scene]:
    """Alle Szenen (z. B. für den Sitzungsmodus: geplante Szenen laufender Abenteuer)."""
    get_campaign_or_404(campaign_id, session)
    stmt = (
        select(Scene)
        .join(Adventure, Adventure.id == Scene.adventure_id)
        .where(
            Scene.campaign_id == campaign_id,
            Scene.deleted_at.is_(None),
            Adventure.deleted_at.is_(None),
        )
    )
    if scene_status:
        stmt = stmt.where(Scene.status == scene_status)
    return list(session.scalars(stmt.order_by(Adventure.id, Scene.sort_order, Scene.id)))


@router.post(
    "/api/adventures/{adventure_id}/scenes",
    response_model=SceneOut,
    status_code=status.HTTP_201_CREATED,
)
def create_scene(
    adventure_id: int, body: SceneCreate, session: Session = Depends(get_session)
) -> Scene:
    adv = crud.get_or_404(session, Adventure, adventure_id)
    values = body.model_dump()
    check_refs(session, adv.campaign_id, values)
    if not values.get("sort_order"):
        last = session.scalar(
            select(func.max(Scene.sort_order)).where(Scene.adventure_id == adventure_id)
        )
        values["sort_order"] = (last or 0) + 1
    scene = Scene(campaign_id=adv.campaign_id, adventure_id=adventure_id)
    _set_participants_and_branches(session, scene, adv.campaign_id, values)
    crud.apply(scene, values)
    session.add(scene)
    session.commit()
    return scene


@router.get("/api/scenes/{scene_id}", response_model=SceneOut)
def get_scene(scene_id: int, session: Session = Depends(get_session)) -> Scene:
    return crud.get_or_404(session, Scene, scene_id)


@router.patch("/api/scenes/{scene_id}", response_model=SceneOut)
def update_scene(
    scene_id: int, body: SceneUpdate, session: Session = Depends(get_session)
) -> Scene:
    scene = crud.get_or_404(session, Scene, scene_id)
    values = crud.patch_values(
        body, {"title", "type", "status", "sort_order", "participants", "branches"}
    )
    check_refs(session, scene.campaign_id, values)
    _set_participants_and_branches(session, scene, scene.campaign_id, values)
    crud.apply(scene, values)
    session.commit()
    return scene


@router.delete("/api/scenes/{scene_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scene(scene_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Scene, scene_id))


@router.post("/api/scenes/{scene_id}/restore", response_model=SceneOut)
def restore_scene(scene_id: int, session: Session = Depends(get_session)) -> Scene:
    scene = crud.get_or_404(session, Scene, scene_id, deleted=True)
    crud.restore(session, scene)
    return scene


# ------------------------------------------------------------------ Quests


@router.get("/api/campaigns/{campaign_id}/quests", response_model=list[QuestOut])
def list_quests(
    campaign_id: int,
    quest_status: QuestStatus | None = None,
    adventure_id: int | None = None,
    session: Session = Depends(get_session),
) -> list[Quest]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Quest).where(Quest.campaign_id == campaign_id, Quest.deleted_at.is_(None))
    if quest_status:
        stmt = stmt.where(Quest.status == quest_status)
    if adventure_id is not None:
        stmt = stmt.where(Quest.adventure_id == adventure_id)
    # Hauptquests zuerst, dann aktive vor offenen, abgeschlossene/gescheiterte zuletzt
    order = (
        Quest.status.in_(("completed", "failed")),
        Quest.type != "main",
        Quest.status != "active",
        func.lower(Quest.title),
    )
    return list(session.scalars(stmt.order_by(*order)))


@router.post(
    "/api/campaigns/{campaign_id}/quests",
    response_model=QuestOut,
    status_code=status.HTTP_201_CREATED,
)
def create_quest(
    campaign_id: int, body: QuestCreate, session: Session = Depends(get_session)
) -> Quest:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    check_refs(session, campaign_id, values)
    quest = Quest(campaign_id=campaign_id, **values)
    session.add(quest)
    session.commit()
    return quest


@router.get("/api/quests/{quest_id}", response_model=QuestOut)
def get_quest(quest_id: int, session: Session = Depends(get_session)) -> Quest:
    return crud.get_or_404(session, Quest, quest_id)


@router.patch("/api/quests/{quest_id}", response_model=QuestOut)
def update_quest(quest_id: int, body: QuestPatch, session: Session = Depends(get_session)) -> Quest:
    quest = crud.get_or_404(session, Quest, quest_id)
    values = crud.patch_values(body, {"title", "type", "status"})
    check_refs(session, quest.campaign_id, values)
    crud.apply(quest, values)
    session.commit()
    return quest


@router.post("/api/quests/{quest_id}/updates", response_model=QuestOut, status_code=201)
def add_quest_update(
    quest_id: int, body: QuestUpdateIn, session: Session = Depends(get_session)
) -> Quest:
    quest = crud.get_or_404(session, Quest, quest_id)
    check_ref(session, GameSession, quest.campaign_id, body.session_id, "Sitzung")
    quest.updates.append(QuestUpdate(text=body.text, session_id=body.session_id))
    session.commit()
    session.refresh(quest)
    return quest


@router.delete("/api/quests/{quest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quest(quest_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Quest, quest_id))


@router.post("/api/quests/{quest_id}/restore", response_model=QuestOut)
def restore_quest(quest_id: int, session: Session = Depends(get_session)) -> Quest:
    quest = crud.get_or_404(session, Quest, quest_id, deleted=True)
    crud.restore(session, quest)
    return quest


# ------------------------------------------------------------------ Belohnungen


@router.get("/api/campaigns/{campaign_id}/rewards", response_model=list[RewardOut])
def list_rewards(
    campaign_id: int,
    scene_id: int | None = None,
    quest_id: int | None = None,
    pc_id: int | None = None,
    session: Session = Depends(get_session),
) -> list[Reward]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Reward).where(Reward.campaign_id == campaign_id, Reward.deleted_at.is_(None))
    if scene_id is not None:
        stmt = stmt.where(Reward.scene_id == scene_id)
    if quest_id is not None:
        stmt = stmt.where(Reward.quest_id == quest_id)
    if pc_id is not None:
        stmt = stmt.where(Reward.given_to_pc_id == pc_id)
    return list(session.scalars(stmt.order_by(Reward.id)))


@router.post(
    "/api/campaigns/{campaign_id}/rewards",
    response_model=RewardOut,
    status_code=status.HTTP_201_CREATED,
)
def create_reward(
    campaign_id: int, body: RewardCreate, session: Session = Depends(get_session)
) -> Reward:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    check_refs(session, campaign_id, values)
    reward = Reward(campaign_id=campaign_id, **values)
    session.add(reward)
    session.commit()
    return reward


@router.patch("/api/rewards/{reward_id}", response_model=RewardOut)
def update_reward(
    reward_id: int, body: RewardUpdate, session: Session = Depends(get_session)
) -> Reward:
    reward = crud.get_or_404(session, Reward, reward_id)
    values = crud.patch_values(body, {"name"})
    check_refs(session, reward.campaign_id, values)
    crud.apply(reward, values)
    session.commit()
    return reward


@router.delete("/api/rewards/{reward_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reward(reward_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Reward, reward_id))


# ------------------------------------------------------------------ Schnellnotiz


@router.post("/api/sessions/{session_id}/quick-note", response_model=SessionOut)
def quick_note(
    session_id: int, body: QuickNoteIn, session: Session = Depends(get_session)
) -> GameSession:
    """Hängt „[HH:MM] Text“ an die Sitzungsnotizen an (serverseitig, damit nichts verloren geht)."""
    game_session = crud.get_or_404(session, GameSession, session_id)
    line = f"[{datetime.now().strftime('%H:%M')}] {body.text.strip()}"
    game_session.notes = "\n".join(x for x in (game_session.notes, line) if x)
    session.commit()
    return game_session


# ------------------------------------------------------------------ Rast


@router.post("/api/sessions/{session_id}/long-rest", response_model=LongRestOut)
def long_rest(session_id: int, session: Session = Depends(get_session)) -> LongRestOut:
    """Lange Rast (Regeln 2024) für die anwesenden SC: TP voll, temporäre TP weg; mit
    Charakterbogen außerdem alle Zauberplätze, Ressourcen und Trefferwürfel zurück und
    Erschöpfung −1."""
    game_session = crud.get_or_404(session, GameSession, session_id)
    out = []
    for pc in sorted(game_session.pcs, key=lambda p: p.name):
        if pc.deleted_at is not None:
            continue
        before = pc.hp_current if pc.hp_current is not None else pc.hp_max
        if pc.hp_max is not None:
            pc.hp_current = pc.hp_max
        pc.hp_temp = 0
        pc.sheet = sheet_rest.long_rest(pc.sheet)
        out.append(
            LongRestPc(
                id=pc.id, name=pc.name, hp_before=before, hp_current=pc.hp_current, hp_max=pc.hp_max
            )
        )
    session.commit()
    return LongRestOut(pcs=out)


@router.post("/api/sessions/{session_id}/short-rest", response_model=LongRestOut)
def short_rest(session_id: int, session: Session = Depends(get_session)) -> LongRestOut:
    """Kurze Rast für die anwesenden SC: Paktmagie-Plätze und Ressourcen „kurze Rast“ zurück.
    Trefferwürfel geben die Spieler selbst aus (am Bogen)."""
    game_session = crud.get_or_404(session, GameSession, session_id)
    out = []
    for pc in sorted(game_session.pcs, key=lambda p: p.name):
        if pc.deleted_at is not None:
            continue
        pc.sheet = sheet_rest.short_rest(pc.sheet)
        hp = pc.hp_current if pc.hp_current is not None else pc.hp_max
        out.append(
            LongRestPc(id=pc.id, name=pc.name, hp_before=hp, hp_current=hp, hp_max=pc.hp_max)
        )
    session.commit()
    return LongRestOut(pcs=out)


# ------------------------------------------------------------------ Sitzung abschließen


@router.post("/api/sessions/{session_id}/close", response_model=SessionCloseOut)
def close_session(
    session_id: int,
    body: SessionCloseIn,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> SessionCloseOut:
    """Zusammenfassung speichern, gespielte Szenen markieren, Backup anlegen."""
    game_session = crud.get_or_404(session, GameSession, session_id)
    if body.summary is not None:
        game_session.summary = body.summary
    for scene_id in set(body.played_scene_ids):
        scene = session.get(Scene, scene_id)
        if scene is None or scene.campaign_id != game_session.campaign_id:
            raise HTTPException(UNPROCESSABLE, "Szene nicht gefunden")
        scene.status = "played"
        scene.played_session_id = game_session.id
    session.commit()
    backup = backup_database(settings, f"sitzung{game_session.number}")
    return SessionCloseOut(
        session=SessionOut.model_validate(game_session),
        backup_file=backup.name if backup else None,
    )


# ------------------------------------------------------------------ Abenteuer-Import


@router.post("/api/campaigns/{campaign_id}/adventure-import", response_model=AdventureImportResult)
def import_adventure_file(
    campaign_id: int,
    body: AdventureFile,
    dry_run: bool = False,
    session: Session = Depends(get_session),
) -> AdventureImportResult:
    """Ganzes Abenteuer aus einer Datei anlegen (Format: docs/ABENTEUER-FORMAT.md).
    `dry_run`: nur prüfen und zählen, nichts speichern."""
    get_campaign_or_404(campaign_id, session)
    try:
        return adventure_import.import_adventure(session, campaign_id, body, dry_run)
    except (adventure_import.AdventureImportError, ValidationError) as exc:
        session.rollback()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc


@router.get("/api/adventures/{adventure_id}/export-info", response_model=AdventureExportInfo)
def adventure_export_info(
    adventure_id: int, session: Session = Depends(get_session)
) -> AdventureExportInfo:
    """Was der Export enthält; Handouts und Tabellen zum Dazuwählen."""
    adventure = crud.get_or_404(session, Adventure, adventure_id)
    return AdventureExportInfo.model_validate(adventure_export.export_info(session, adventure))


@router.get("/api/adventures/{adventure_id}/export")
def export_adventure_file(
    adventure_id: int,
    npcs: str = "",
    locations: str = "",
    handouts: str = "",
    tables: str = "",
    session: Session = Depends(get_session),
) -> Response:
    """Abenteuer als Datei im Abenteuer-Format (Gegenstück zum Import, ohne Bilder).
    `npcs`, `locations`, `handouts`, `tables`: zusätzliche IDs, kommagetrennt."""
    adventure = crud.get_or_404(session, Adventure, adventure_id)

    def ids(value: str) -> list[int]:
        return [int(x) for x in value.split(",") if x.strip().isdigit()]

    extra = {
        "npc": ids(npcs),
        "location": ids(locations),
        "handout": ids(handouts),
        "random_table": ids(tables),
    }
    data = adventure_export.export_adventure(session, adventure, extra)
    name = adventure_export.file_name(adventure)
    return Response(
        content=json.dumps(data, ensure_ascii=False, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
