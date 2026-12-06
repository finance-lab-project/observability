"""Summarize private OTLP/HTTP JSON GenAI spans without exposing trace attributes."""
import json
import re
import sys


def summarize(payload):
    seen = set()
    coverage = {"input": [], "output": []}
    for resource in payload["resourceSpans"]:
        for scope in resource.get("scopeSpans", []):
            for span in scope.get("spans", []):
                attrs = {a["key"]: a.get("value", {}) for a in span.get("attributes", [])}
                if attrs.get("gen_ai.operation.name", {}).get("stringValue") not in {
                    "chat", "generate_content", "text_completion"
                }:
                    continue
                # GenAI client requests are counted once even if the export is replayed.
                if span.get("kind") not in (3, "SPAN_KIND_CLIENT"):
                    continue
                trace = span.get("traceId", "")
                identifier = span.get("spanId", "")
                if not re.fullmatch("[a-fA-F0-9]{32}", trace) or not re.fullmatch("[a-fA-F0-9]{16}", identifier):
                    raise ValueError("invalid OTLP span identity")
                key = (trace.lower(), identifier.lower())
                if key in seen:
                    continue
                seen.add(key)
                for direction, values in coverage.items():
                    count = attrs.get(f"gen_ai.usage.{direction}_tokens", {}).get("intValue")
                    if isinstance(count, (int, str)) and re.fullmatch(r"[0-9]+", str(count)):
                        values.append(int(count))
    return {
        "requests": len(seen),
        **{f"{k}_tokens": {"observed_requests": len(values),
                           "observed_sum": sum(values) if values else None,
                           "total": sum(values) if values and len(values) == len(seen) else None}
           for k, values in coverage.items()},
    }


if __name__ == "__main__":
    json.dump(summarize(json.load(sys.stdin)), sys.stdout, indent=2)
    print()
