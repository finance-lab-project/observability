import unittest
from provider_usage import summarize


class ProviderUsageTest(unittest.TestCase):
    def test_replay_and_missing_fields_preserve_unknown_coverage(self):
        attrs = [
            {"key": "gen_ai.operation.name", "value": {"stringValue": "chat"}},
            {"key": "gen_ai.usage.input_tokens", "value": {"intValue": "0"}},
            {"key": "gen_ai.input.messages", "value": {"stringValue": "private"}},
        ]
        first = {"traceId": "a" * 32, "spanId": "b" * 16, "kind": 3, "attributes": attrs}
        second = dict(first, spanId="c" * 16, attributes=attrs[:1])
        third = dict(first, spanId="d" * 16, kind=2)
        payload = {"resourceSpans": [{"scopeSpans": [{"spans": [first, first, second, third]}]}]}
        result = summarize(payload)
        self.assertEqual(result["requests"], 2)
        self.assertEqual(result["input_tokens"], {"observed_requests": 1, "observed_sum": 0, "total": None})
        self.assertEqual(result["output_tokens"]["observed_sum"], None)
        self.assertNotIn("private", str(result))
