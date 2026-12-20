"""Run inside the API container after seeding and starting the service."""
import json
import time
from urllib.error import URLError
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:8000"


def request(path, payload=None):
    body = json.dumps(payload).encode() if payload is not None else None
    req = Request(BASE + path, data=body, headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=30) as response:
        return response.read()


for attempt in range(30):
    try:
        health = json.loads(request("/health"))
        break
    except URLError:
        if attempt == 29:
            raise
        time.sleep(1)
assert health["nodes"] >= 20
assert json.loads(request("/ownership/172.20.4.37"))["owners"][0]["id"] == "team"
path = json.loads(request("/path", {"source": "172.20.4.37", "destination": "10.80.6.20"}))
assert len(path["documented_path"]) == 7
assert path["live_reachability_verified"] is False
result = json.loads(request("/investigate", {"question": "Why can 172.20.4.37 not reach 10.80.6.20 over HTTPS?"}))
assert result["answer"] and result["investigation"]["evidence"]
assert result["investigation"]["hypotheses"]
assert json.loads(request("/discrepancies"))["observed_without_exact_plan"]
assert json.loads(request("/changes/dst"))["changes"]
assert b"NetLedger Intelligence" in request("/")
print("HTTP, synchronized graph, lexical retrieval, Rust membership and workbench smoke tests passed.")
