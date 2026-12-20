"""Contract tests using HTTP transports in memory. No credentials or cloud access."""
import json
import os
from unittest import TestCase
from unittest.mock import Mock, patch

import httpx

from netrag.cloud import MistralEmbeddings, OpenRouter, Pinecone
from netrag.config import SetupError, validate
from netrag.engine import Snapshot
from netrag.runtime import Runtime
from netrag.workflow import build_workflow


class CloudTests(TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"RAG_PROFILE": "cloud", "PINECONE_API_KEY": "fake-pc",
                                      "MISTRAL_API_KEY": "fake-ms", "OPENROUTER_API_KEY": "fake-or"},
                         clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.data = Snapshot.load()

    def test_local_never_constructs_hosted_clients(self):
        with patch.dict(os.environ, {"RAG_PROFILE": "local", "LANGFUSE_TRACING": "true"}), \
                patch("netrag.runtime.Pinecone", side_effect=AssertionError), \
                patch("netrag.runtime.OpenRouter", side_effect=AssertionError), \
                patch("netrag.runtime.langfuse_client", side_effect=AssertionError):
            rt = Runtime()
            self.assertFalse(rt.health()["langfuse"])
            self.assertIn("Branch Network Ops [team]", rt.investigate("Who owns 172.20.4.37?")["answer"])
            rt.close()

    def test_configuration_fails_closed(self):
        validate()
        for bad in [{"MISTRAL_API_KEY": ""}, {"AURA_URI": "bolt://localhost"},
                    {"LANGFUSE_TRACING": "true"},
                    {"AURA_URI": "neo4j+s://unrelated.test", "AURA_USER": "a", "AURA_PASSWORD": "b"}]:
            with patch.dict(os.environ, bad), self.assertRaises(SetupError):
                validate()

    def test_mistral_batch(self):
        def respond(req):
            self.assertEqual(req.headers["Authorization"], "Bearer fake-ms")
            self.assertEqual(json.loads(req.content)["input"], ["a", "b"])
            return httpx.Response(200, json={"data": [
                {"index": 1, "embedding": [1.0]*1024}, {"index": 0, "embedding": [2.0]*1024}]})
        vectors = MistralEmbeddings(httpx.MockTransport(respond))(["a", "b"])
        self.assertEqual([v[0] for v in vectors], [2, 1])

    def test_mistral_invalid_data_and_safe_errors(self):
        for code, body in [(200, {"data": [{"index": 0, "embedding": [1]}]}),
                           (200, {"data": []}), (401, {"message": "secret response fake-ms"})]:
            transport = httpx.MockTransport(lambda req: httpx.Response(code, json=body))
            with self.assertRaises(SetupError) as fail:
                MistralEmbeddings(transport)(["demo"])
            self.assertNotIn("fake-ms", str(fail.exception))

    def test_pinecone_round_trip(self):
        def respond(req):
            self.assertEqual(req.headers["Api-Key"], "fake-pc")
            if req.url.host == "api.pinecone.io":
                return httpx.Response(200, json={"host": "synthetic.pinecone.io", "dimension": 1024,
                                                "metric": "cosine", "status": {"ready": True}})
            self.assertEqual(req.url.host, "synthetic.pinecone.io")
            if req.url.path == "/vectors/fetch":
                self.assertEqual(set(req.url.params.get_list("ids")), set(self.data.nodes))
                self.assertEqual(req.url.params["namespace"], index.namespace)
                return httpx.Response(200, json={"vectors": {k: {} for k in self.data.nodes}})
            payload = json.loads(req.content)
            self.assertEqual(payload["namespace"], index.namespace)
            if req.url.path == "/vectors/upsert":
                self.assertTrue(all(set(v) == {"id", "values"} for v in payload["vectors"]))
                return httpx.Response(200, json={"upsertedCount": len(payload["vectors"])})
            self.assertEqual(req.url.path, "/query")
            return httpx.Response(200, json={"matches": [{"id": "team"}]})
        index = Pinecone(self.data, httpx.MockTransport(respond))
        index.connect()
        index.seed(lambda texts: [[1.0]*1024 for _ in texts])
        self.assertEqual(index.search([1.0]*1024, 1), [self.data.nodes["team"]])

    def test_pinecone_no_implicit_provisioning(self):
        def missing(req):
            self.assertEqual(req.method, "GET")
            return httpx.Response(404)
        for seed in (True, False):
            with self.assertRaises(SetupError):
                Pinecone(self.data, httpx.MockTransport(missing)).connect(seed=seed)

    def test_pinecone_rejects_wrong_index(self):
        for dim, host in [(384, "valid.pinecone.io"), (1024, "unrelated.test")]:
            body = {"host": host, "dimension": dim, "metric": "cosine", "status": {"ready": True}}
            transport = httpx.MockTransport(lambda req: httpx.Response(200, json=body))
            with self.assertRaises(SetupError):
                Pinecone(self.data, transport).connect()

    def test_openrouter_langchain(self):
        def complete(req):
            self.assertEqual(str(req.url), "https://openrouter.ai/api/v1/chat/completions")
            self.assertEqual(req.headers["authorization"], "Bearer fake-or")
            payload = json.loads(req.content)
            self.assertIn("OWNED_BY", payload["messages"][1]["content"])
            evidence = json.loads(payload["messages"][1]["content"])
            self.assertTrue(all("id" not in link for link in evidence["links"]))
            self.assertIn("[team]", evidence["allowed_citations"])
            self.assertNotIn("fake-", str(payload["messages"]))
            msg = {"role": "assistant", "content": "Branch Network Ops [team] owns the block [src]."}
            return httpx.Response(200, json={"id": "test", "object": "chat.completion",
                                            "created": 1, "model": payload["model"],
                                            "choices": [{"index": 0, "message": msg,
                                                         "finish_reason": "stop"}]})
        with httpx.Client(transport=httpx.MockTransport(complete)) as client:
            flow = build_workflow(self.data, OpenRouter(client))
            result = flow.invoke({"question": "Who owns 172.20.4.37?"})
            self.assertEqual(result["answer_source"], "OpenRouter", result.get("warning"))

    def test_unknown_ip_and_citations(self):
        model, vectors = Mock(), Mock(return_value=[])
        flow = build_workflow(self.data, model, vectors)
        result = flow.invoke({"question": "Who owns 192.0.2.1?"})
        self.assertEqual(result["answer_source"], "insufficient evidence")
        model.answer.assert_not_called()
        vectors.assert_not_called()
        for answer in ("Someone [fake]", "No citations", "A [team] and [missing reference]"):
            model.answer.return_value = answer
            result = flow.invoke({"question": "Who owns 172.20.4.37?"})
            self.assertEqual(result["answer_source"], "snapshot")
            self.assertTrue(result["warning"])
        model.answer.side_effect = SetupError("Model unavailable.")
        self.assertEqual(flow.invoke({"question": "Who owns 172.20.4.37?"})["answer_source"], "snapshot")

    def test_trace_opt_in(self):
        rt = Runtime.__new__(Runtime)
        rt.workflow, rt.trace = Mock(), Mock()
        with patch("langfuse.langchain.CallbackHandler") as handler:
            rt.investigate("test")
            rt.workflow.invoke.assert_called_once_with({"question": "test"},
                                                        config={"callbacks": [handler.return_value]})
