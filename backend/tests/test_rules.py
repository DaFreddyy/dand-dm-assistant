def test_house_rule_crud_search_and_soft_delete(client, campaign):
    cid = campaign["id"]
    created = client.post(
        f"/api/campaigns/{cid}/house-rules",
        json={
            "title": "Kritische Treffer: maximaler Schaden",
            "category": "rule",
            "summary": "Ein Würfel zeigt das Maximum\nDer zweite wird geworfen",
            "aliases": ["Krit", " ", "Brutale Krits "],
            "overrides": "srd521:rule/critical-hit",
            "override_mode": "replace",
        },
    )
    assert created.status_code == 201
    rule = created.json()
    assert rule["lang"] == "de"
    assert rule["aliases"] == ["Krit", "Brutale Krits"]

    patched = client.patch(
        f"/api/house-rules/{rule['id']}", json={"details": "**Nur für SC**", "lang": None}
    ).json()
    assert patched["details"] == "**Nur für SC**"
    assert patched["lang"] == "de"  # null bei Pflichtfeldern wird ignoriert

    # In Strg+K-Suche und Backlinks registriert
    hits = client.get(f"/api/campaigns/{cid}/search?q=maximum").json()
    assert [(h["type"], h["id"]) for h in hits] == [("house_rule", rule["id"])]

    assert (
        client.patch(f"/api/house-rules/{rule['id']}", json={"category": "spam"}).status_code == 422
    )

    client.delete(f"/api/house-rules/{rule['id']}")
    assert client.get(f"/api/campaigns/{cid}/house-rules").json() == []
    assert client.get(f"/api/campaigns/{cid}/search?q=maximum").json() == []
    client.post(f"/api/house-rules/{rule['id']}/restore")
    assert len(client.get(f"/api/campaigns/{cid}/house-rules").json()) == 1


def test_house_rules_are_per_campaign_and_not_for_players(client, campaign):
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    client.post(f"/api/campaigns/{campaign['id']}/house-rules", json={"title": "Flanken"})
    assert client.get(f"/api/campaigns/{other['id']}/house-rules").json() == []
    paths = client.get("/openapi.json").json()["paths"]
    assert not [p for p in paths if p.startswith("/api/player") and "rule" in p]
