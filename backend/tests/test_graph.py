def test_relation_graph(client, campaign):
    cid = campaign["id"]

    def post(path, body):
        res = client.post(f"/api/campaigns/{cid}/{path}", json=body)
        assert res.status_code == 201, res.text
        return res.json()

    thalia = post("pcs", {"name": "Thalia"})
    brom = post("pcs", {"name": "Brom"})
    zhent = post("factions", {"name": "Zhentarim"})
    iarno = post(
        "npcs",
        {
            "name": "Iarno",
            "faction_id": zhent["id"],
            "status": "dead",
            "backstory": f"Arbeitet für [[faction:{zhent['id']}|Zhentarim]]",
        },
    )
    sildar = post("npcs", {"name": "Sildar", "dm_notes": f"Sucht [[npc:{iarno['id']}|Iarno]]"})
    post(
        "interactions",
        {
            "summary": "Rettung aus der Höhle",
            "whole_party": True,
            "npc_ids": [sildar["id"]],
            "attitude_changes": [
                {"npc_id": sildar["id"], "attitude": "friendly"},
                {"npc_id": sildar["id"], "pc_id": brom["id"], "attitude": "allied"},
            ],
        },
    )
    post("interactions", {"summary": "Streit", "pc_ids": [brom["id"]], "npc_ids": [sildar["id"]]})
    deleted = post("npcs", {"name": "Gelöscht"})
    client.delete(f"/api/npcs/{deleted['id']}")

    graph = client.get(f"/api/campaigns/{cid}/graph").json()
    nodes = {n["key"]: n for n in graph["nodes"]}
    assert list(nodes) == [
        f"pc:{brom['id']}",
        f"pc:{thalia['id']}",
        f"npc:{iarno['id']}",
        f"npc:{sildar['id']}",
        f"faction:{zhent['id']}",
    ]
    assert nodes[f"npc:{iarno['id']}"]["inactive"] is True
    assert nodes[f"npc:{sildar['id']}"]["group_attitude"] == "friendly"

    edges = {(e["kind"], e["source"], e["target"]): e for e in graph["edges"]}
    assert ("member", f"npc:{iarno['id']}", f"faction:{zhent['id']}") in edges
    attitude = edges[("attitude", f"npc:{sildar['id']}", f"pc:{brom['id']}")]
    assert attitude["attitude"] == "allied"
    assert edges[("met", f"pc:{brom['id']}", f"npc:{sildar['id']}")]["count"] == 2
    assert edges[("met", f"pc:{thalia['id']}", f"npc:{sildar['id']}")]["count"] == 1
    assert ("mention", f"npc:{sildar['id']}", f"npc:{iarno['id']}") in edges
    assert ("mention", f"npc:{iarno['id']}", f"faction:{zhent['id']}") in edges
    assert not any(k == "met" and s.startswith("pc:") and t.startswith("pc:") for k, s, t in edges)


def test_graph_is_empty_for_new_campaign(client, campaign):
    assert client.get(f"/api/campaigns/{campaign['id']}/graph").json() == {"nodes": [], "edges": []}
