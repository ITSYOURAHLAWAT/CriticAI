"""Application-wide access policy, keyed by matched FastAPI route templates."""
import hmac
from ipaddress import ip_address
import os
from collections import OrderedDict, deque
from math import ceil
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request

# New mutations require admin access unless explicitly opened here.
PUBLIC_POSTS = {
    "/evaluate", "/evaluate/stream", "/playground/chat", "/playground/evaluate",
    "/api/critique/stream", "/api/studio/rag", "/api/studio/optimize",
    "/ab-test/stream", "/batch/{session_id}/start",
    "/dataset/upload", "/batch/create", "/templates/{template_id}/use",
}
MODEL_ROUTES = PUBLIC_POSTS.difference({
    "/dataset/upload", "/batch/create", "/templates/{template_id}/use",
}) | {
    "/provider/test", "/summary/model/{model_name:path}",
    "/summary/{eval_id}", "/summary/regenerate/{eval_id}",
}


class ModelLimiter:
    """Sliding window shared across model routes in one server process."""

    def __init__(self, limit=12, window=60):
        self.limit = limit
        self.window = window
        self.clients = OrderedDict()
        self.lock = Lock()

    def check(self, host):
        with self.lock:
            now = monotonic()
            cutoff = now - self.window
            # Ordered by most recent accepted request.
            while self.clients and next(iter(self.clients.values()))[-1] <= cutoff:
                self.clients.popitem(last=False)
            hits = self.clients.setdefault(host, deque())
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if len(hits) >= self.limit:
                raise HTTPException(
                    429, "Model request limit reached. Try again later.",
                    headers={"Retry-After": str(ceil(hits[0] - cutoff))},
                )
            hits.append(now)
            self.clients.move_to_end(host)


def client_ip(request: Request):
    # Only the public Render ingress is trusted to overwrite CF-Connecting-IP.
    # X-Forwarded-For may contain attacker-supplied entries.
    if os.getenv("RENDER") == "true":
        values = request.headers.getlist("cf-connecting-ip")
        if len(values) == 1 and "%" not in values[0]:
            try:
                address = ip_address(values[0])
                return str(getattr(address, "ipv4_mapped", None) or address)
            except ValueError:
                pass
        return "unknown-render-client"
    return request.client.host if request.client else "unknown"


async def enforce_access(request: Request):
    path = request.scope["route"].path
    public_post = request.method == "POST" and path in PUBLIC_POSTS
    if request.method not in {"GET", "HEAD", "OPTIONS"} and not public_post:
        expected = os.getenv("ADMIN_TOKEN", "").strip()
        if not expected:
            raise HTTPException(503, "Admin actions are disabled on this server.")
        values = request.headers.getlist("ADMIN_TOKEN")
        if len(values) != 1 or not hmac.compare_digest(values[0].encode(), expected.encode()):
            raise HTTPException(403, "A valid admin token is required.")
    if path in MODEL_ROUTES:
        request.app.state.model_limiter.check(client_ip(request))
