import io

from PIL import Image

from tests.conftest import make_png


def upload(client, cid, data, kind="portrait", name="bild.png"):
    return client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": (name, data, "image/png")},
        data={"kind": kind},
    )


def test_upload_creates_variants(client, campaign):
    resp = upload(client, campaign["id"], make_png())
    assert resp.status_code == 201
    media = resp.json()
    assert (media["width"], media["height"], media["kind"]) == (2000, 1000, "portrait")

    thumb = client.get(f"/api/media/{media['id']}/thumb")
    assert thumb.headers["content-type"] == "image/webp"
    assert max(Image.open(io.BytesIO(thumb.content)).size) == 256

    preview = Image.open(io.BytesIO(client.get(f"/api/media/{media['id']}/preview").content))
    assert max(preview.size) == 1600

    original = client.get(f"/api/media/{media['id']}/original")
    assert original.headers["content-type"] == "image/png"
    assert "immutable" in original.headers["cache-control"]


def test_upload_deduplicates(client, campaign):
    data = make_png(color="blue")
    first = upload(client, campaign["id"], data).json()
    second = upload(client, campaign["id"], data).json()
    assert first["id"] == second["id"]
    assert len(client.get(f"/api/campaigns/{campaign['id']}/media").json()) == 1


def test_rejects_non_image(client, campaign):
    resp = upload(client, campaign["id"], b"kein bild", name="x.png")
    assert resp.status_code == 422


def test_list_filters_by_kind(client, campaign):
    upload(client, campaign["id"], make_png(color="green"), kind="map")
    upload(client, campaign["id"], make_png(color="yellow"), kind="portrait")
    maps = client.get(f"/api/campaigns/{campaign['id']}/media", params={"kind": "map"}).json()
    assert [m["kind"] for m in maps] == ["map"]
