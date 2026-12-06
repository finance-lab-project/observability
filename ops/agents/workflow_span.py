"""Measure the verified runner step at its source and write a public OTLP span."""
import json
import os
import re
import secrets
import subprocess
import sys
import time


def telemetry(start, end, exit_code, env):
    attributes = {
        "finance_lab.stage": "verify",
        "finance_lab.source": "runner_process",
    }
    for key, attribute, pattern in (
        ("GITHUB_RUN_ID", "ci.pipeline.run.id", r"[0-9]+"),
        ("GITHUB_RUN_ATTEMPT", "finance_lab.attempt", r"[0-9]+"),
        ("OBS_PULL", "vcs.change.id", r"[0-9]+"),
        ("OBS_REVISION", "vcs.ref.head.revision", r"[a-f0-9]{40}"),
        ("GITHUB_REPOSITORY", "vcs.repository.name", r"finance-lab-project/observability"),
    ):
        value = env.get(key, "")
        if re.fullmatch(pattern, value):
            attributes[attribute] = value
    span = {
        "traceId": secrets.token_hex(16),
        "spanId": secrets.token_hex(8),
        "name": "verify.workflow-metrics",
        "kind": 1,
        "startTimeUnixNano": str(start),
        "endTimeUnixNano": str(end),
        "attributes": [{"key": k, "value": {"stringValue": v}} for k, v in attributes.items()],
        "events": [{"timeUnixNano": str(end), "name": "completed" if exit_code == 0 else "failed"}],
        "status": {"code": 1 if exit_code == 0 else 2},
    }
    resource = {"attributes": [{"key": "service.name", "value": {"stringValue": "finance-lab.workflow"}}]}
    return {"resourceSpans": [{"resource": resource, "scopeSpans": [
        {"scope": {"name": "finance-lab.runner"}, "spans": [span]}
    ]}]}


def main(command):
    start = time.time_ns()
    try:
        code = subprocess.run(command, check=False).returncode
    except FileNotFoundError:
        code = 127
    except PermissionError:
        code = 126
    payload = json.dumps(telemetry(start, max(start, time.time_ns()), code, os.environ))
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as out:
            out.write("### Measured verification span\n\n")
            out.write("<details><summary>OTLP/HTTP JSON</summary>\n\n```json\n" + payload + "\n```\n</details>\n")
    else:
        print(payload)
    return code if code >= 0 else 128 - code


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] != "--":
        sys.exit("usage: workflow_span.py -- executable [arguments ...]")
    sys.exit(main(sys.argv[2:]))
