import pytest
from fastapi.testclient import TestClient

from api import main, security


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ADMIN_TOKEN", "test-only")
    monkeypatch.setattr(main.app.state, "model_limiter", security.ModelLimiter())
    return TestClient(main.app)


@pytest.mark.parametrize("method,path", [
    ("POST", path) for path in (
        "/provider/save-key", "/provider/test?provider=groq", "/alerts/save",
        "/alerts/test", "/rubrics", "/templates/custom", "/batch/a/cancel",
        "/summary/regenerate/a", "/model-card/regenerate/a",
    )
] + [
    ("DELETE", path) for path in (
        "/evaluations/a", "/rubrics/a", "/playground/history", "/playground/history/a",
        "/dataset/session/a", "/templates/custom/a",
    )
])
def test_admin_fail_closed(client, monkeypatch, method, path):
    assert client.request(method, path).status_code == 403
    assert client.request(method, path, headers={"ADMIN_TOKEN": "wrong"}).status_code == 403
    monkeypatch.delenv("ADMIN_TOKEN")
    assert client.request(method, path).status_code == 503
    assert client.request(method, path, headers={"ADMIN_TOKEN": "wrong"}).status_code == 503
    assert client.request(method, path, headers={"ADMIN_TOKEN": "test-only"}).status_code == 503


def test_authorized_delete(client, monkeypatch):
    calls = []
    monkeypatch.setattr(main.db, "delete_evaluation", calls.append)
    result = client.delete("/evaluations/a", headers={"ADMIN_TOKEN": "test-only"})
    assert result.json() == {"success": True, "id": "a"}
    assert calls == ["a"]


def test_render_client_isolation(client, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    monkeypatch.setattr(main.app.state, "model_limiter", security.ModelLimiter(limit=1))
    monkeypatch.setattr(main, "_test_provider_with_key", lambda *args: {"ok": True})

    def call(edge_ip, forwarded):
        headers = {"ADMIN_TOKEN": "test-only", "X-Forwarded-For": forwarded}
        if edge_ip:
            headers["CF-Connecting-IP"] = edge_ip
        return client.post("/provider/test?provider=groq", headers=headers).status_code

    assert call("192.0.2.1", "192.0.2.1") == 200
    assert call("192.0.2.1", "203.0.113.7, 192.0.2.1") == 429
    assert call("192.0.2.2", "192.0.2.1") == 200
    assert call(None, "203.0.113.8") == 200
    assert call("bad", "203.0.113.9") == 429


def test_cors(client):
    for origin, allowed in [
        ("https://critic-ai-application.vercel.app", True),
        ("http://localhost:5173", True),
        ("https://unrelated.vercel.app", False),
        ("https://critic-ai-application.vercel.app.example.com", False),
    ]:
        result = client.options("/alerts/save", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "ADMIN_TOKEN, content-type",
        })
        assert result.headers.get("access-control-allow-origin") == (origin if allowed else None)


def test_shared_limit(client, monkeypatch):
    monkeypatch.setattr(security, "monotonic", lambda: 100)
    monkeypatch.setattr(main, "_test_provider_with_key", lambda *args: {"ok": True})
    for _ in range(12):
        response = client.post("/provider/test?provider=groq", headers={"ADMIN_TOKEN": "test-only"})
        assert response.json() == {"ok": True}
    for path in ["/api/critique/stream", "/evaluate/stream", "/api/studio/rag",
                 "/api/studio/optimize", "/playground/chat", "/batch/a/start", "/ab-test/stream"]:
        result = client.post(path, headers={"X-Forwarded-For": "other"})
        assert result.status_code == 429
        assert result.headers["Retry-After"] == "60"
    assert client.get("/evaluate").status_code == 429
    assert client.get("/summary/model/test").status_code == 429
    assert client.get("/health").status_code == 200
    main.app.state.model_limiter.check("different-client")
    monkeypatch.setattr(security, "monotonic", lambda: 160)
    assert client.post("/provider/test?provider=groq", headers={"ADMIN_TOKEN": "test-only"}).status_code == 200
