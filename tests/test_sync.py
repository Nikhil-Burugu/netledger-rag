"""Offline projection, retrieval and publication boundary checks."""
import json
import unittest
from unittest.mock import Mock, patch

from netrag.api import scenarios
from netrag.config import ROOT, SetupError
from netrag.engine import Snapshot, addresses_in
from netrag.projection import project
from netrag.providers import corpus_id
from netrag.vector_sync import chunks, digest, index_for
from netrag.workflow import build_workflow


def block(i=1, cidr="172.20.4.0/24", **kwargs):
    return {"id": i, "cidr": cidr, "name": "Voice", "owner": "Demo", "site_id": 1,
            "site": "Branch North", "vlan": 145, "vlan_type": "Voice", "gateway": None,
            "description": "", "state": "used", "parent_id": None, **kwargs}


def fixture(blocks, changes=()):
    sites = [dict(id=i, name=name, kind="test", code="")
             for i, name in enumerate(["Branch North", "Headquarters"], 1)]
    overlay = json.loads((ROOT / "data/topology.json").read_text(encoding="utf-8"))
    return project(sites, blocks, changes, [{"name": "Voice"}], overlay)


class ProjectionTests(unittest.TestCase):
    def test_ipv6_and_repeated_ipv4(self):
        self.assertEqual(addresses_in("From 10.1.2.3 to 2001:db8:100::25. 10.1.2.3"),
                         ["10.1.2.3", "2001:db8:100::25"])
        self.assertEqual(addresses_in("10.0.0.1/24"), ["10.0.0.1"])

    def test_ownership_replacement_and_stable_identity(self):
        a = fixture([block(gateway="172.20.4.1")])
        b = fixture([block(owner="Operations")])
        self.assertNotEqual(corpus_id(a), corpus_id(b))
        self.assertFalse(b.related("src", "HAS_GATEWAY"))
        self.assertEqual(b.related("src", "OWNED_BY")[0]["name"], "Operations")
        self.assertEqual(a.nodes["src"]["source_id"], b.nodes["src"]["source_id"])
        self.assertEqual(corpus_id(b), corpus_id(fixture([block(owner="Operations")])))

    def test_deletion_detaches_synthetic_topology(self):
        s = fixture([])
        self.assertNotIn("src", s.nodes)
        self.assertFalse(any(e["from"] == "src" or e["to"] == "src" for e in s.edges))
        self.assertTrue(s.investigate("Who owns 172.20.4.37?")["abstain"])

    def test_reused_cidr_has_separate_history(self):
        changes = [dict(id=i, commit_id=i, subject="172.20.4.0/24", action=action,
                        prior={"owner": "Former"}, current={}, message="test", recorded="2026-01-01")
                   for i, action in [(3, "add-block"), (2, "remove-block"), (1, "add-block")]]
        s = fixture([block()], changes)
        self.assertEqual([n["commit"] for n in s.changes("src")], [3])
        self.assertEqual([n["commit"] for n in s.changes("retired-2")], [2, 1])

    def test_branch_filter(self):
        s = fixture([block(), block(2, "172.20.6.0/24", site_id=2, site="Headquarters")])
        r = s.investigate("Which voice networks exist across branch offices?")
        self.assertEqual([n["name"] for n in r["evidence"] if n["kind"] == "Block"], ["172.20.4.0/24"])

    def test_incident_filter(self):
        r = fixture([]).investigate("Which previous incident affected voice registration?")
        self.assertEqual([n["id"] for n in r["evidence"] if n["kind"] == "Incident"], ["inc-voice"])

    def test_observation_filter(self):
        s = fixture([block(2, "10.80.6.0/24")])
        r = s.investigate("Which observed Azure allocations are missing from IPAM?")
        self.assertEqual([n["id"] for n in r["evidence"] if n["kind"] == "Observation"], ["drift"])

    def test_catalog_hides_grading_keys(self):
        self.assertEqual(len({s["question"] for s in scenarios()}), 21)
        self.assertTrue(all(set(s) == {"question", "label", "goal"} for s in scenarios()))

    def test_retired_search_hit_excluded_from_current_ownership(self):
        s = fixture([block()])
        flow = build_workflow(s, vector_search=lambda q: [s.nodes["archived-lab"]])
        r = flow.invoke({"question": "Who owns 172.20.4.37?"})["investigation"]
        self.assertIn("archived-lab", r["retrieval"]["vector"])
        self.assertNotIn("archived-lab", r["top_five"])

    def test_search_failure_preserves_facts(self):
        model = Mock()
        flow = build_workflow(Snapshot.load(), model, Mock(side_effect=SetupError("Offline")))
        r = flow.invoke({"question": "Who owns 172.20.4.37?"})
        self.assertIn("Branch Network Ops", r["answer"])
        self.assertIn("unavailable", r["warning"])
        model.answer.assert_not_called()

    def test_vector_scope_and_batching(self):
        with patch("netrag.vector_sync.Pinecone") as ctor:
            with self.assertRaises(SetupError):
                index_for(Snapshot.load(), "another-app")
            ctor.assert_not_called()
        self.assertEqual([len(b) for b in chunks(range(129))], [64, 64, 1])
        self.assertNotEqual(digest("before"), digest("after"))
