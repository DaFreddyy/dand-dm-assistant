"""Initiative: Reihenfolge, Zugwechsel, Ausgabe für DM und Spieler."""

import random

from app.models import Combat, Combatant, GameMap
from app.models.combat import SIZE_SQUARES
from app.models.templates import stat
from app.schemas import (
    CombatantOut,
    CombatAreaOut,
    CombatOut,
    PlayerArea,
    PlayerCombatant,
    PlayerInitiative,
    PlayerToken,
)
from app.services.fog import is_visible


def modifier(score: int | None) -> int:
    return (score - 10) // 2 if score is not None else 0


def order(combat: Combat) -> list[Combatant]:
    """Höchste Initiative zuerst; Gleichstand: höherer Bonus, dann wer zuerst dazukam.
    Teilnehmer ohne Initiative stehen am Ende (noch nicht gewürfelt)."""
    alive = [c for c in combat.combatants if c.deleted_at is None]
    return sorted(
        alive,
        key=lambda c: (c.initiative is None, -(c.initiative or 0), -c.initiative_bonus, c.id),
    )


def hp(c: Combatant) -> tuple[int | None, int | None, int]:
    """(aktuell, max, temporär) – Spielercharaktere führen ihre TP am Charakter."""
    if c.kind == "pc" and c.pc is not None:
        maximum = c.pc.hp_max
        current = c.pc.hp_current if c.pc.hp_current is not None else maximum
        return current, maximum, c.pc.hp_temp or 0
    return c.hp_current, c.hp_max, c.hp_temp or 0


def portrait(c: Combatant) -> int | None:
    if c.pc is not None:
        return c.pc.portrait_media_id
    if c.npc is not None:
        return c.npc.portrait_media_id
    return None


def speed(c: Combatant) -> str | None:
    """Bewegungsrate als Text („9 m, Fliegen 18 m“) – vom Charakter bzw. NPC inkl. Vorlage."""
    if c.pc is not None:
        return c.pc.speed
    if c.npc is not None:
        return stat(c.npc, "speed")
    return None


def to_out(combat: Combat) -> CombatOut:
    combatants = []
    for c in order(combat):
        current, maximum, temp = hp(c)
        combatants.append(
            CombatantOut(
                id=c.id,
                kind=c.kind,
                pc_id=c.pc_id,
                npc_id=c.npc_id,
                name=c.name,
                initiative=c.initiative,
                initiative_bonus=c.initiative_bonus,
                hp_current=current,
                hp_max=maximum,
                hp_temp=temp,
                ac=c.ac if c.kind != "pc" or not c.pc else c.pc.ac,
                conditions=list(c.conditions or []),
                hidden=c.hidden,
                note=c.note,
                portrait_media_id=portrait(c),
                col=c.col,
                row=c.row,
                size=c.size or "medium",
                speed=speed(c),
                death_successes=c.death_successes or 0,
                death_failures=c.death_failures or 0,
                legendary_max=c.legendary_max,
                legendary_used=c.legendary_used or 0,
                reaction_used=bool(c.reaction_used),
                resources_used=dict(c.resources_used or {}),
                effects=list(c.effects or []),
                light_m=c.light_m,
                darkvision_m=c.darkvision_m,
                level=c.level or 0,
                player_name=player_name(c),
                name_visible_to_players=name_visible(c),
            )
        )
    return CombatOut(
        id=combat.id,
        campaign_id=combat.campaign_id,
        session_id=combat.session_id,
        scene_id=combat.scene_id,
        map_id=combat.map_id,
        status=combat.status,
        round=combat.round,
        current_id=combat.current_id,
        shown_to_players=combat.shown_to_players,
        combatants=combatants,
        areas=[CombatAreaOut.model_validate(a, from_attributes=True) for a in alive_areas(combat)],
        player_across=list(combat.player_across or []),
    )


CONCENTRATION = "srd521:rule/concentration"


def _drop_effects(combat: Combat, gone) -> None:
    """Effekte entfernen, für die `gone(effect)` gilt; ihr Zustand verschwindet mit, wenn ihn
    kein anderer Effekt mehr verursacht."""
    lost: list[int] = []
    for c in combat.combatants:
        effects = list(c.effects or [])
        if not effects:
            continue
        keep = [e for e in effects if not gone(e)]
        if len(keep) == len(effects):
            continue
        removed = [e for e in effects if gone(e)]
        still = {e.get("condition") for e in keep}
        drop = {
            e.get("condition")
            for e in removed
            if e.get("condition") and e.get("condition") not in still
        }
        c.effects = keep
        if drop:
            c.conditions = [x for x in (c.conditions or []) if x not in drop]
        if CONCENTRATION in drop:  # Konzentration abgelaufen → ihre Effekte bei anderen enden auch
            lost.append(c.id)
    for caster in lost:
        _drop_effects(combat, lambda e, caster=caster: e.get("concentration_of") == caster)


def expire_effects(
    combat: Combat, ended_id: int | None, ended_round: int, started_id: int | None
) -> None:
    """Zugwechsel: Effekte „bis zum Ende von X“ (X hat gerade beendet) und „bis zum Beginn von Y“
    (Y ist jetzt dran) laufen ab, sobald ihre Runde erreicht ist."""
    now = combat.round

    def gone(e: dict) -> bool:
        u = e.get("until") or {}
        if u.get("at") == "end" and u.get("who") == ended_id and u.get("round", 0) <= ended_round:
            return True
        return u.get("at") == "start" and u.get("who") == started_id and u.get("round", 0) <= now

    _drop_effects(combat, gone)


def end_concentration(combat: Combat, caster_id: int) -> None:
    """Konzentration verloren: alle Effekte dieses Zaubers enden (bei allen Teilnehmern)."""
    _drop_effects(combat, lambda e: e.get("concentration_of") == caster_id)


def step(combat: Combat, direction: int) -> None:
    """Nächster (+1) bzw. vorheriger (-1) Zug; über das Ende hinaus beginnt eine neue Runde."""
    ended_id, ended_round = combat.current_id, combat.round
    _step(combat, direction)
    if direction > 0:
        expire_effects(combat, ended_id, ended_round, combat.current_id)


def _step(combat: Combat, direction: int) -> None:
    reihe = order(combat)
    if not reihe:
        combat.current_id = None
        return
    ids = [c.id for c in reihe]
    if combat.current_id not in ids:
        combat.current_id = ids[0] if direction > 0 else ids[-1]
        if direction > 0:
            start_turn(reihe[0])
        return
    i = ids.index(combat.current_id) + direction
    if i >= len(ids):
        combat.round += 1
        i = 0
    elif i < 0:
        if combat.round == 1:
            i = 0
        else:
            combat.round -= 1
            i = len(ids) - 1
    combat.current_id = ids[i]
    if direction > 0:
        start_turn(reihe[i])


def start_turn(c: Combatant) -> None:
    """Regeln 2024: zu Beginn des eigenen Zugs Reaktion und legendäre Aktionen zurück."""
    c.reaction_used = False
    c.legendary_used = 0


def roll_missing(combat: Combat, rng: random.Random | None = None) -> int:
    """Würfelt Initiative für NPCs und Sonstige ohne Wert (Spieler würfeln selbst)."""
    rng = rng or random.Random()
    n = 0
    for c in combat.combatants:
        if c.deleted_at is None and c.initiative is None and c.kind != "pc":
            c.initiative = rng.randint(1, 20) + c.initiative_bonus
            n += 1
    return n


UNKNOWN_NAME = "Unbekannte Gestalt"


def name_visible(c: Combatant) -> bool:
    """Spieler sehen NPC-Namen nur, wenn der NPC bekannt oder ein generischer Gegner ist."""
    if c.kind != "npc" or c.npc is None:
        return True
    return c.npc.known_to_players or c.npc.is_generic


def player_name(c: Combatant) -> str:
    """Name in der Spieleransicht – dieselbe Regel wie bei Porträts (`player.npc_public_name`):
    ein gesetzter öffentlicher Name gilt immer, sonst echter Name nur bei bekannten bzw.
    generischen NPCs, ansonsten „Unbekannte Gestalt“."""
    npc = c.npc if c.kind == "npc" else None
    if npc is None:
        return c.name
    if npc.known_to_players:
        return npc.public_name or npc.name
    if npc.is_generic:
        return c.name  # nummeriert („Goblin 2“)
    return npc.public_name or UNKNOWN_NAME


def to_player(combat: Combat) -> PlayerInitiative:
    out = []
    for c in order(combat):
        if c.hidden:
            continue
        current, maximum, _ = hp(c)
        known_npc = c.npc is not None and c.npc.known_to_players
        out.append(
            PlayerCombatant(
                id=c.id,
                name=player_name(c),
                is_pc=c.kind == "pc",
                current=c.id == combat.current_id,
                defeated=bool(maximum) and current is not None and current <= 0,
                conditions=list(c.conditions or []),
                portrait_media_id=portrait(c) if c.kind == "pc" or known_npc else None,
            )
        )
    return PlayerInitiative(round=combat.round, combatants=out)


def token_portrait(c: Combatant) -> int | None:
    """Porträt für die Spieler: nur Spielercharaktere und bekannte NPCs (sonst verrät das Bild,
    wer hinter „Unbekannte Gestalt“ steckt)."""
    known_npc = c.npc is not None and c.npc.known_to_players
    return portrait(c) if c.kind == "pc" or known_npc else None


def token_visible(c: Combatant, game_map: GameMap) -> bool:
    """Für die Spieler-Battlemap: platziert, nicht verborgen und – außer Spielercharakteren –
    mit dem Mittelpunkt in einem aufgedeckten Bereich."""
    if c.deleted_at is not None or c.hidden or c.col is None or c.row is None:
        return False
    if (c.level or 0) != (game_map.level or 0):  # anderes Stockwerk
        return False
    if c.kind == "pc":
        return True
    size = game_map.grid_size_px
    width, height = game_map.width, game_map.height
    if not size or not width or not height:
        return False
    half = SIZE_SQUARES.get(c.size, 1) * size / 2
    x = (game_map.grid_offset_x % size + c.col * size + half) / width
    y = (game_map.grid_offset_y % size + c.row * size + half) / height
    return is_visible(game_map, x, y)


def level_label(level: int) -> str:
    """Wie `levelLabel` im Frontend: EG, OG 1, UG 1."""
    return "EG" if level == 0 else f"OG {level}" if level > 0 else f"UG {-level}"


def _across(c: Combatant, combat: Combat, game_map: GameMap) -> str | None:
    """Schild „↓ EG“, wenn ein SC den Teilnehmer auf der Nachbarebene durch eine Öffnung sieht."""
    here = game_map.level or 0
    there = c.level or 0
    if c.id not in (combat.player_across or []) or abs(there - here) != 1:
        return None
    if c.deleted_at is not None or c.hidden or c.col is None or c.row is None:
        return None
    return f"{'↑' if there > here else '↓'} {level_label(there)}"


def to_player_tokens(combat: Combat, game_map: GameMap) -> list[PlayerToken]:
    out = []
    for c in order(combat):
        across = _across(c, combat, game_map)
        if across is None and not token_visible(c, game_map):
            continue
        current, maximum, _ = hp(c)
        down = bool(maximum) and current is not None and current <= 0
        hurt = (
            c.kind != "pc"
            and bool(maximum)
            and current is not None
            and not down
            and current * 2 <= maximum
        )
        out.append(
            PlayerToken(
                id=c.id,
                name=player_name(c),
                is_pc=c.kind == "pc",
                col=c.col,
                row=c.row,
                size=c.size or "medium",
                current=c.id == combat.current_id,
                defeated=down,
                badly_hurt=hurt,
                conditions=list(c.conditions or []),
                has_portrait=token_portrait(c) is not None,
                level_label=across,
            )
        )
    return out


def alive_areas(combat: Combat):
    return [a for a in combat.areas if a.deleted_at is None]


def to_player_areas(combat: Combat, level: int = 0) -> list[PlayerArea]:
    return [
        PlayerArea.model_validate(a, from_attributes=True)
        for a in alive_areas(combat)
        if not a.hidden and (a.level or 0) == level
    ]
