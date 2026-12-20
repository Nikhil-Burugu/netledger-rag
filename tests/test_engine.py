import unittest

from netrag.engine import Snapshot
from netrag.providers import LocalHashEmbeddings
from netrag.cli import evaluate
from netrag.workflow import build_workflow


class InvestigationTests(unittest.TestCase):
    def setUp(self):
        self.s = Snapshot.load()

    def test_dataset(self):
        self.assertGreaterEqual(len(self.s.nodes), 20)
        self.assertEqual(len(self.s.data["questions"]), 10)

    def test_ownership_and_longest_prefix(self):
        blocks = self.s.containing("172.20.4.37")
        self.assertEqual(blocks[0]["id"], "src")
        self.assertEqual(self.s.related("src", "OWNED_BY")[0]["id"], "team")
        self.assertEqual(self.s.containing("invalid"), [])

    def test_documented_path(self):
        path = self.s.endpoint_path("172.20.4.37", "10.80.6.20")
        self.assertEqual([n["id"] for n in path], ["src", "br", "hub", "gw", "fw", "vnet", "dst"])
        self.assertEqual(self.s.endpoint_path("192.0.2.1", "10.80.6.20"), [])

    def test_drift_and_changes(self):
        self.assertEqual([n["id"] for n in self.s.discrepancies()], ["drift"])
        self.assertEqual({n["id"] for n in self.s.changes("dst")}, {"c2", "c3"})

    def test_evaluation(self):
        results = evaluate(self.s, LocalHashEmbeddings())
        self.assertEqual(len(results), 10)
        for row in results:
            self.assertTrue(0 <= row["graph_recall_at_5"] <= 1)
            self.assertTrue(0 <= row["vector_recall_at_5"] <= 1)

    def test_investigation_has_evidence(self):
        result = self.s.investigate("Who owns 172.20.4.37?")
        self.assertTrue({"src", "team", "branch"} <= {n["id"] for n in result["evidence"]})

    def test_https_context_is_already_complete_before_vector_search(self):
        question = "Why can 172.20.4.37 not reach 10.80.6.20 over HTTPS?"
        direct = self.s.investigate(question)
        self.assertEqual(len(direct["documented_path"]), 7)
        ids = [n["id"] for n in direct["evidence"]]
        self.assertTrue({"policy", "route"} <= set(ids))
        flow = build_workflow(self.s, vector_search=lambda q: [self.s.nodes["c2"]])
        result = flow.invoke({"question": question})["investigation"]
        self.assertEqual(result["retrieval"]["vector"], ["c2"])
        self.assertEqual(result["retrieval"]["added"], [])
        self.assertEqual([n["id"] for n in result["evidence"]], ids)

    def test_inspect_without_hosted_calls(self):
        from unittest.mock import patch
        from netrag.api import Question, inspect_records
        with patch("netrag.api.runtime") as rt:
            rt.return_value.data = self.s
            result = inspect_records(Question(question="Who owns 172.20.4.37?"))
            self.assertEqual(result["answer_source"], "tools")
            rt.return_value.investigate.assert_not_called()


if __name__ == "__main__":
    unittest.main()
