"""Opt-in mutation test for the independent Week 2 demo. Keeps the test's commit history."""
import argparse
import ipaddress
import json
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:8081/api/"
PARENT = "10.95.240.0/23"
CHILD = "10.95.241.0/24"
IP = "10.95.241.34"


def http(path, body=None):
    content = None if body is None else json.dumps(body).encode()
    req = Request(BASE + path, data=content, headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=25) as res:
        return json.load(res)


def inspect(question):
    return http("intelligence/inspect", {"question": question})["investigation"]


def wait(commit_id):
    start = time.monotonic()
    while time.monotonic() - start < 145:
        state = http("intelligence/sync")
        event = next((e for e in state["events"] if e["commit_id"] == commit_id), None)
        if event and event["state"] == "failed":
            raise RuntimeError(event["error"])
        if event and event["state"] in ("synchronized", "superseded") and not state["stale"]:
            graph = http("intelligence/graph")
            assert graph["revision"] == state["live"]["revision"]
            metrics = state["live"]["metrics"]
            assert metrics["blocks"] == state["blocks"]
            print(f"Commit {commit_id} -> v{state['live']['version']} in {time.monotonic()-start:.1f}s",
                  metrics, flush=True)
            return graph
        time.sleep(1)
    raise TimeoutError(f"Commit {commit_id} was not published")


def save(message, changes):
    return http("commits", {"message": "Synthetic sync test. " + message,
                            "changes": changes})["commit"]["id"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--week2-demo", action="store_true", required=True)
    parser.parse_args()
    if not __debug__:
        raise RuntimeError("Safety checks require Python without -O")
    assert http("intelligence/health")["dataset"] == "synthetic"
    blocks = http("blocks")["blocks"]
    network = ipaddress.ip_network(PARENT)
    assert not any(ipaddress.ip_network(b["cidr"]).overlaps(network) for b in blocks)
    child = {"cidr": CHILD, "name": "Temporary training segment", "owner": "Demo Red", "state": "used",
             "site": "DC West", "gateway": "10.95.241.1", "vlan": 875, "vlanType": "Data"}
    add = {"action": "add-block", "block": child}
    latest = http("commits")["commits"][0]["id"]
    try:
        save("Reject duplicate entries", [add, add])
        raise AssertionError("Expected rollback")
    except HTTPError as exc:
        assert exc.code == 400
    assert http("commits")["commits"][0]["id"] == latest
    assert not any(b["cidr"] == CHILD for b in http("blocks")["blocks"])
    assert inspect(f"Who owns {IP}?")["abstain"]
    wait(save("Create test segment", [add]))
    result = inspect(f"Who owns {IP}?")
    assert "Demo Red" in str(result["findings"])
    change = {"action":"change-block", "cidr":CHILD,
              "block":{**child, "owner":"Demo Blue", "site":"DC East", "vlan":876, "gateway":None}}
    parent = {"action":"add-block","block":{"cidr":PARENT,"name":"Temporary training parent","state":"used"}}
    graph = wait(save("Transfer ownership and insert a parent", [change, parent]))
    by_name = {n["name"]: n["id"] for n in graph["nodes"] if n["kind"] == "Block"}
    assert any(e["from"] == by_name[PARENT] and e["to"] == by_name[CHILD] and e["rel"] == "CONTAINS"
               for e in graph["edges"])
    assert not any(e["from"] == by_name[CHILD] and e["rel"] == "HAS_GATEWAY" for e in graph["edges"])
    facts = str(inspect(f"Who owns {IP}?")["findings"])
    assert "Demo Blue" in facts and "Demo Red" not in facts and "DC East" in facts
    # Refuse the cascading removal if another user has added or changed anything in this range.
    owned = {b["cidr"]: b for b in http("blocks")["blocks"] if ipaddress.ip_network(b["cidr"]).overlaps(network)}
    assert set(owned) == {PARENT, CHILD} and owned[PARENT]["name"] == "Temporary training parent"
    assert owned[CHILD]["owner"] == "Demo Blue" and owned[CHILD]["name"] == child["name"]
    wait(save("End temporary training", [{"action":"remove-block","cidr":PARENT}]))
    assert inspect(f"Who owns {IP}?")["abstain"]
    assert "Demo Blue" in str(inspect(f"What was {CHILD} previously used for?")["findings"])
    print("PASS rollback, new owner, bulk edit, reparenting, stale link removal, cascade and history")


if __name__ == "__main__":
    main()
