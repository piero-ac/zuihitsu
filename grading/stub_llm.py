"""Stub LLM for E2E tests: speaks just enough of the Anthropic Messages API.

The grading service points ANTHROPIC_BASE_URL here under E2E, so the real model
is never called in tests.

  POST /v1/messages  Answers with a `report_target_items` tool_use block. If a
                     script matches the Essay and has `items`, they are
                     returned as-is. Otherwise every detected item is judged
                     correct and no undetected item is a clear attempt.
                     If the matching script still has entries in `fail`, the
                     first one is used up and answered instead: "malformed" is
                     a 200 with no tool_use block, "error" is a 500.
  POST /scripts      Registers a script: {"essayContains": str,
                     "items": [...] | null, "delayMs": int (optional, to make
                     progress UI observable), "fail": ["malformed" | "error", ...]
                     (optional)}. Optional feedback fields (see
                     e2e/support/stub-llm.ts): "annotations": [...] (LLM
                     format, default none), "overallFeedback": str (default a
                     stock sentence; "{politenessLevel}" in it is replaced by
                     the request's Politeness Level), "padding": {"flagged": bool,
                     "explanation": str} (default not flagged). The newest matching script wins. Tests use
                     their own Essay text, so scripts from parallel tests don't
                     collide.
  GET  /health

Run: python stub_llm.py --port 58101   (stdlib only)
"""

import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOOL_NAME = "report_target_items"
FAILURES = ("malformed", "error")

_scripts: list[dict] = []
_lock = threading.Lock()


DEFAULT_OVERALL_FEEDBACK = "Stub feedback: clear sentences overall. Next, try joining short sentences with から."


def _feedback(script: dict | None, payload: dict) -> dict:
    """The Annotations, Overall Feedback and padding flag: scripted, else none, stock text, not flagged.
    "{politenessLevel}" in a scripted Overall Feedback becomes the Politeness Level the Essay was graded in."""
    script = script or {}
    feedback = script.get("overallFeedback", DEFAULT_OVERALL_FEEDBACK)
    return {
        "annotations": script.get("annotations", []),
        "overall_feedback": feedback.replace("{politenessLevel}", str(payload.get("politenessLevel"))),
        "padding": script.get("padding", {"flagged": False}),
    }


def _respond(request: dict) -> tuple[int, dict]:
    # The grading service sends the Essay and Target Items as the last text block, in JSON.
    blocks = request["messages"][-1]["content"]
    payload = json.loads([b for b in blocks if b.get("type") == "text"][-1]["text"])
    essay = payload["essay"]
    with _lock:
        script = next((s for s in reversed(_scripts) if s["essayContains"] in essay), None)
        failure = script["fail"].pop(0) if script is not None and script["fail"] else None
    if script is not None:
        time.sleep(script.get("delayMs", 0) / 1000)
    if failure == "error":
        return 500, {"type": "error", "error": {"type": "api_error", "message": "stub failure"}}
    if failure == "malformed":
        return 200, _message(request, [{"type": "text", "text": "Sorry, I can't grade this Essay."}])

    if script is not None and script.get("items") is not None:
        items = script["items"]
    else:
        items = [
            {"id": i["id"], "correct": True} if i["detected"] else {"id": i["id"], "clear_attempt": False}
            for i in payload["targetItems"]
        ]
    return 200, _message(
        request, [{"type": "tool_use", "id": "toolu_stub", "name": TOOL_NAME, "input": {"items": items, **_feedback(script, payload)}}]
    )


def _message(request: dict, content: list[dict]) -> dict:
    return {
        "id": "msg_stub",
        "type": "message",
        "role": "assistant",
        "model": request.get("model", "stub"),
        "stop_reason": "tool_use" if content[0]["type"] == "tool_use" else "end_turn",
        "content": content,
        "usage": {"input_tokens": 0, "output_tokens": 0},
    }


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self) -> dict:
        return json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"ok": True})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path == "/v1/messages":
            self._send(*_respond(self._body()))
        elif self.path == "/scripts":
            script = self._body()
            script["fail"] = list(script.get("fail") or [])
            if any(f not in FAILURES for f in script["fail"]):
                self._send(400, {"error": f"fail entries must be one of {FAILURES}"})
                return
            with _lock:
                _scripts.append(script)
            self._send(201, {"ok": True})
        else:
            self._send(404, {"error": "not found"})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=58101)
    port = parser.parse_args().port
    print(f"stub LLM on http://localhost:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
