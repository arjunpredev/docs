"""Run guide snippets with the published SDK and mocked HTTP; never submit work."""
import contextlib
import io
import json
import os
from pathlib import Path
import re
import tempfile
from unittest.mock import patch
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parent.parent
IDENTIFIER = "507f1f77bcf86cd799439011"
SPEC = {"_id": IDENTIFIER, "status": "completed", "codingAgentSpecMarkdown": "# Plan"}
BATCH = {
    "id": IDENTIFIER, "status": "completed", "total": 1, "completed": 1,
    "results": [{"status": "SUCCESS", "data": {"heading": "Example Domains"}, "creditsUsed": 0.1}],
    "totalCreditsUsed": 0.1,
}
private_calls = []
calls = []
uploads = []
streams = []
agent_calls = []
AGENT_PROJECT = {"projectId": IDENTIFIER, "sessionId": "507f1f77bcf86cd799439012"}
AGENT_EVENTS = [
    ("cursor", {"cursor": "c1"}),
    ("status", {"state": "running", "agentStatus": "Planning", "runTitle": None}),
    ("message.delta", {"messageId": IDENTIFIER, "delta": "Planning the habit tracker. "}),
    ("tool", {"messageId": IDENTIFIER, "tool": "write_file", "toolId": "t1", "text": "", "completed": False}),
    ("message", {"messageId": IDENTIFIER, "role": "assistant", "content": "Plan ready.", "completed": True}),
    ("done", {"state": "idle"}),
]
AGENT_STATUS = {
    "projectId": IDENTIFIER, "sessionId": AGENT_PROJECT["sessionId"], "state": "idle", "agentStatus": None,
    "runTitle": None, "chatMode": "auto", "progress": {"percent": 40, "done": 2, "total": 5, "left": 3, "ready": 1},
    "summary": "2 of 5 built", "creditsUsed": 12.5,
    "features": [{"id": "f1", "name": "Sign in", "status": "works", "statusText": "Works", "doneStories": 2, "totalStories": 2}],
}


def response(value):
    result = requests.Response()
    result.status_code = 200
    result._content = json.dumps(value).encode()
    result._content_consumed = True  # A fully buffered fixture has no raw socket to close.
    result.headers["Content-Type"] = "application/json"
    return result


def send(method, url, **kwargs):
    parsed = urlparse(url)
    assert parsed.scheme == "https"
    if parsed.netloc == "predev.internal.yourcompany.com":
        assert method == "POST" and parsed.path == "/agent/projects"
        private_calls.append(parsed.path)
    else:
        assert parsed.netloc == "api.pre.dev"
    assert kwargs["headers"]["Authorization"] == "Bearer docs-test-key"
    calls.append((method, parsed.path))
    if parsed.path.startswith("/agent/projects"):
        return agent(method, parsed.path.replace(IDENTIFIER, ":id"), kwargs)
    if method == "POST":
        if kwargs.get("files"):
            file = kwargs["files"]["file"]
            assert len(file) == 3 and file[2] == "application/pdf"
            assert isinstance(json.loads(kwargs["data"]["docURLs"]), list)
            assert kwargs["data"]["async"] == "true"
            uploads.append(True)
            return response({"specId": IDENTIFIER, "status": "pending"})
        body = kwargs["json"]
        if parsed.path in ("/fast-spec", "/deep-spec"):
            assert body["input"]
            return response({"specId": IDENTIFIER, "status": "pending"} if body.get("async") else SPEC)
        assert parsed.path == "/browser-agent"
        assert body["tasks"][0]["url"] == "https://www.iana.org/help/example-domains"
        if body.get("stream"):
            streams.append(True)
            result = response({})
            result.iter_lines = lambda **unused: iter([
                "event: task_event", 'data: {"taskIndex":0,"type":"navigation","timestamp":1}', "",
                "event: done", "data: " + json.dumps(BATCH), "",
            ])
            return result
        return response({"id": IDENTIFIER, "status": "processing"} if body.get("async") else BATCH)
    if parsed.path.startswith("/spec-status/"):
        return response(SPEC)
    if parsed.path in ("/list-specs", "/find-specs"):
        return response({"specs": [SPEC], "total": 1, "hasMore": False})
    if parsed.path == "/credits-balance":
        return response({"success": True, "creditsRemaining": 42.5})
    if parsed.path == "/browser-agent-status":
        return response({"total": 0, "cap": 25})
    if parsed.path == "/list-browser-agents":
        return response({"batches": [BATCH], "total": 1, "hasMore": False})
    if parsed.path.startswith("/browser-agent/"):
        return response(BATCH)
    raise AssertionError(f"Unmocked SDK request: {method} {parsed.path}")


def agent(method, route, kwargs):
    agent_calls.append(f"{method} {route}")
    body = kwargs.get("json") or {}
    if route == "/agent/projects":
        assert body["prompt"]
        return response(AGENT_PROJECT)
    if route == "/agent/projects/:id/messages":
        assert body["message"]
        return response({"sessionId": AGENT_PROJECT["sessionId"]})
    if route == "/agent/projects/:id/build":
        assert isinstance(body["all"], bool)
        return response({"sessionId": AGENT_PROJECT["sessionId"], "kind": "all" if body["all"] else "next"})
    if route == "/agent/projects/:id/stop":
        return response({"stopped": True, "message": ""})
    if route == "/agent/projects/:id/status":
        return response(AGENT_STATUS)
    if route == "/agent/projects/:id/events":
        assert kwargs.get("stream") is True
        result = response({})
        lines = [": ping", ""]
        for event, data in AGENT_EVENTS:
            lines += ["event: " + event, "data: " + json.dumps(data), ""]
        result.iter_lines = lambda **unused: iter(lines)
        return result
    raise AssertionError(f"Unmocked agent request: {method} {route}")


def post(url, **kwargs):
    return send("POST", url, **kwargs)


def get(url, **kwargs):
    return send("GET", url, **kwargs)


def reject_network(*args, **kwargs):
    raise AssertionError("Unmocked network access is forbidden in documentation tests")


guides = ["architect-agent/sdks/overview", "browser-agents/quickstart", "api-reference/quickstart", "sovereign/setup"]
with tempfile.TemporaryDirectory(prefix="predev-docs-python-") as directory:
    pdf = Path(directory) / "requirements.pdf"
    pdf.write_bytes(b"%PDF-1.4\nExample fixture\n")
    with patch.dict(os.environ, {"PREDEV_API_KEY": "docs-test-key"}), \
         patch("requests.post", post), patch("requests.get", get), \
         patch("requests.sessions.Session.request", reject_network):
        for guide in guides:
            text = (ROOT / (guide + ".mdx")).read_text()
            blocks = re.findall(r"```python[^\n]*\n([\s\S]*?)\n\s*```", text)
            assert blocks, guide
            code = "\n".join(blocks).replace('open("requirements.pdf",', f"open({str(pdf)!r},")
            with contextlib.redirect_stdout(io.StringIO()):
                exec(compile(code, guide, "exec"), {})
        # The SDK sample on each endpoint page (x-codeSamples in the OpenAPI file): each one runs on its own.
        endpoint_samples = 0
        for url, methods in json.loads((ROOT / "api-reference/openapi.json").read_text())["paths"].items():
            for method, operation in methods.items():
                for sample in operation.get("x-codeSamples", []) if isinstance(operation, dict) else []:
                    if sample["lang"] != "Python":
                        continue
                    with contextlib.redirect_stdout(io.StringIO()):
                        exec(compile(sample["source"], f"openapi {method} {url}", "exec"), {})
                    endpoint_samples += 1
assert endpoint_samples >= 16, endpoint_samples
assert private_calls == ["/agent/projects"]
assert len(uploads) == 1
assert len(streams) == 1
for call in ("POST /agent/projects", "GET /agent/projects/:id/events", "POST /agent/projects/:id/build",
             "GET /agent/projects/:id/status", "POST /agent/projects/:id/messages", "POST /agent/projects/:id/stop"):
    assert call in agent_calls, f"agent example never called {call}"
print(f"Python guide checks passed: {len(guides)} guides, {endpoint_samples} endpoint samples, {len(calls)} mocked requests, dictionary responses, MIME and SSE verified")
