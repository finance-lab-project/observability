import unittest

from workflow_span import telemetry


class WorkflowSpanTest(unittest.TestCase):
    def test_exports_only_verified_dimensions(self):
        env = {"GITHUB_RUN_ID": "77", "OBS_REVISION": "a" * 40,
               "OBS_PULL": "password=secret", "GITHUB_TOKEN": "secret"}
        payload = telemetry(10, 20, 1, env)
        span = payload["resourceSpans"][0]["scopeSpans"][0]["spans"][0]
        self.assertEqual(span["status"]["code"], 2)
        self.assertEqual(span["events"][0]["name"], "failed")
        self.assertEqual(len(span["traceId"]), 32)
        self.assertNotIn("secret", str(payload))
        self.assertIn("ci.pipeline.run.id", str(payload))
        self.assertNotIn("vcs.change.id", str(payload))
        self.assertNotIn("gen_ai", str(payload))

    def test_success_is_reported(self):
        span = telemetry(1, 2, 0, {})["resourceSpans"][0]["scopeSpans"][0]["spans"][0]
        self.assertEqual(span["events"][0]["name"], "completed")
        self.assertEqual(span["status"]["code"], 1)
