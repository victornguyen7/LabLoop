"""A JSON API over the loop, so the interface can take a run and track it.

Stdlib ``http.server``. No framework: the whole surface is six routes over files on
disk, and a dependency that needs pinning and patching for that is not worth it.

    uv run labloop-server            # then: cd frontend && npm run dev

The frontend reaches it through a Next.js rewrite of /api, so requests are
same-origin from the browser's point of view. There is deliberately no
``Access-Control-Allow-Origin`` header: this process has no authentication, and
handing any page on the internet the right to drive a scientist's local run is not a
convenience worth having.

State is the *inputs* -- the run definition, the batches proposed, and the results
typed back in. The model is rebuilt from them on demand, so there is no serialised
estimator to go stale and no derived number that can disagree with its own inputs.
"""

from __future__ import annotations

import argparse
import json
import re
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from secrets import token_hex

from .intake import load_run, rebuild, round_record
from .webdata import run_payload, summary

# A run id becomes a filename, so it is matched strictly rather than cleaned. A
# cleaner that misses one case writes outside the runs directory.
RUN_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,47}$")
MAX_BODY = 4 * 1024 * 1024

# ponytail: one lock for every write. Single-user local tool; per-run locks only if
# two people ever point at the same runs directory.
_LOCK = threading.Lock()

TEMPLATE = {
    "title": "Amide coupling optimisation",
    "description": "4-aminopyridine + benzoic acid, 0.1 mmol scale, 24 h.",
    "objective": {"name": "yield", "unit": "%", "direction": "maximise", "target": 85},
    "batch_size": 8,
    "variables": [
        {"name": "temperature", "kind": "continuous", "low": 20, "high": 80, "steps": 7},
        {"name": "equiv_base", "kind": "continuous", "low": 1.0, "high": 3.0, "steps": 5},
        {"name": "catalyst", "kind": "categorical", "levels": ["HATU", "EDC", "T3P", "none"]},
        {"name": "solvent", "kind": "categorical", "levels": ["DMF", "MeCN", "THF"]},
    ],
}


class Problem(Exception):
    """A bad request, with the status to answer it with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


# -- the store --------------------------------------------------------------
def runs_dir() -> Path:
    return Path(__file__).resolve().parents[2] / "runs"


def _path(run_id: str) -> Path:
    if not RUN_ID.match(run_id):
        raise Problem(400, f"not a run id: {run_id!r}")
    return runs_dir() / f"{run_id}.json"


def _slug(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", str(title).lower()).strip("-")[:28]
    return f"{base or 'run'}-{token_hex(3)}"


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def read_state(run_id: str) -> dict:
    path = _path(run_id)
    if not path.exists():
        raise Problem(404, f"no run called {run_id!r}")
    return json.loads(path.read_text())


def write_state(state: dict) -> None:
    state["updated"] = _now()
    path = _path(state["id"])
    path.parent.mkdir(parents=True, exist_ok=True)
    # Write then move, so a crash mid-write cannot leave a half-parsed run behind.
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(state, indent=1))
    tmp.replace(path)


def all_states() -> list[dict]:
    out = []
    for path in sorted(runs_dir().glob("*.json")):
        try:
            out.append(json.loads(path.read_text()))
        except (OSError, json.JSONDecodeError):
            continue  # a run we cannot read must not take the list down with it
    return sorted(out, key=lambda s: s.get("updated", s.get("created", "")), reverse=True)


# -- the operations ---------------------------------------------------------
def view(state: dict) -> dict:
    """Rebuild the model from the stored inputs and shape it for the interface."""
    return run_payload(state, rebuild(state))


def create(body: dict) -> dict:
    """Define a run, and design its first batch."""
    spec = body.get("spec")
    if not isinstance(spec, dict):
        raise Problem(400, "send a run definition as `spec`")
    if not spec.get("variables"):
        raise Problem(400, "a run needs at least one variable")

    # Pasted text is parsed by pandas rather than by hand in the browser: quoting,
    # stray whitespace and blank lines are exactly what a hand-rolled split(",")
    # gets wrong, and this is a scientist pasting out of a spreadsheet.
    frame = None
    csv_text = str(body.get("resultsCsv") or "").strip()
    rows = body.get("results")
    if csv_text:
        import io

        import pandas as pd

        try:
            frame = pd.read_csv(io.StringIO(csv_text))
        except Exception as e:  # noqa: BLE001
            raise Problem(400, f"could not read those pasted results: {e}") from e
        if frame.empty:
            raise Problem(400, "those pasted results have a header but no rows")
    elif rows:
        import pandas as pd

        frame = pd.DataFrame(rows)

    try:
        run = load_run(spec, frame)
    except (ValueError, KeyError) as e:
        raise Problem(400, str(e)) from e

    state = {
        "id": _slug(spec.get("title", "run")),
        "created": _now(),
        "spec": spec,
        "rounds": [],
    }
    # Stored, not re-derived: the pasted rows are averaged into round 1, so by the
    # time a run is reloaded the individual replicates are gone.
    if run.spread:
        state["spread"] = run.spread
    # Results handed in at creation are round 1: experiments the scientist had already
    # run before the model existed. They are history, not a plan, so they are stored
    # as entered rather than proposed.
    if run.n_observed:
        entered = run.campaign.rounds[0]
        state["rounds"].append(
            {
                "number": 1,
                "reason": "entered from your existing results",
                "timestamp": _now(),
                "conditions": [int(i) for i in entered.idx],
                "predicted": [None] * len(entered.idx),
                "predictedSd": [None] * len(entered.idx),
                "results": [
                    round(float(run.goal.sign * v), 4)
                    for v in run.campaign.y_obs[: len(entered.idx)]
                ],
                "mu": None,
                "sd": None,
            }
        )
    state["rounds"].append(round_record(run, len(state["rounds"]) + 1))
    write_state(state)
    return run_payload(state, run)


def enter_results(run_id: str, body: dict) -> dict:
    """File the results of the pending round, then design the next one."""
    state = read_state(run_id)
    pending = [r for r in state["rounds"] if r.get("results") is None]
    if not pending:
        raise Problem(409, "this run has no batch waiting for results")
    target = pending[0]

    number = body.get("number", target["number"])
    if int(number) != int(target["number"]):
        raise Problem(409, f"round {target['number']} is the one awaiting results")

    results = body.get("results")
    if not isinstance(results, list) or len(results) != len(target["conditions"]):
        raise Problem(
            400,
            f"send {len(target['conditions'])} results for round {target['number']}",
        )
    try:
        values = [round(float(v), 6) for v in results]
    except (TypeError, ValueError) as e:
        raise Problem(400, "every result has to be a number") from e

    target["results"] = values
    run = rebuild(state)
    state["rounds"].append(round_record(run, len(state["rounds"]) + 1))
    write_state(state)
    return run_payload(state, run)


def undo_last(run_id: str) -> dict:
    """Drop the most recently entered round, for a mistyped plate."""
    state = read_state(run_id)
    entered = [r for r in state["rounds"] if r.get("results") is not None]
    if not entered:
        raise Problem(409, "nothing has been entered yet")
    last = entered[-1]
    last["results"] = None
    # Anything proposed after it was designed on data that is now withdrawn.
    state["rounds"] = [r for r in state["rounds"] if r["number"] <= last["number"]]
    write_state(state)
    return view(state)


# -- the http layer ---------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    server_version = "labloop"

    def log_message(self, fmt: str, *args) -> None:  # noqa: A002
        print(f"  {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}")

    def _send(self, status: int, payload: dict | list) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            raise Problem(413, "that request is too large")
        if not length:
            return {}
        try:
            return json.loads(self.rfile.read(length))
        except json.JSONDecodeError as e:
            raise Problem(400, f"that is not JSON: {e}") from e

    def _route(self) -> dict | list:
        parts = [p for p in self.path.split("?")[0].strip("/").split("/") if p]
        if not parts or parts[0] != "api":
            raise Problem(404, "no such endpoint")
        rest = parts[1:]

        if self.command == "GET":
            if rest == ["health"]:
                return {"ok": True, "runs": len(list(runs_dir().glob("*.json")))}
            if rest == ["template"]:
                return {"spec": TEMPLATE}
            if rest == ["runs"]:
                return [summary(s) for s in all_states()]
            if len(rest) == 2 and rest[0] == "runs":
                return view(read_state(rest[1]))

        if self.command == "POST":
            with _LOCK:
                if rest == ["runs"]:
                    return create(self._body())
                if len(rest) == 3 and rest[0] == "runs" and rest[2] == "results":
                    return enter_results(rest[1], self._body())
                if len(rest) == 3 and rest[0] == "runs" and rest[2] == "undo":
                    return undo_last(rest[1])

        if self.command == "DELETE" and len(rest) == 2 and rest[0] == "runs":
            with _LOCK:
                _path(rest[1]).unlink(missing_ok=True)
                return {"ok": True}

        raise Problem(404, f"no route for {self.command} {self.path}")

    def _handle(self) -> None:
        try:
            self._send(200, self._route())
        except Problem as e:
            self._send(e.status, {"error": e.message})
        except (ValueError, KeyError) as e:
            # A bad run definition is the user's typo, not a server fault, and the
            # message is the only thing that tells them which field to fix.
            self._send(400, {"error": str(e)})
        except Exception as e:  # noqa: BLE001
            self._send(500, {"error": f"{type(e).__name__}: {e}"})

    do_GET = _handle
    do_POST = _handle
    do_DELETE = _handle


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--host", default="127.0.0.1", help="loopback only by default")
    a = p.parse_args()

    runs_dir().mkdir(parents=True, exist_ok=True)
    print(f"labloop api on http://{a.host}:{a.port}  runs in {runs_dir()}")
    ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
