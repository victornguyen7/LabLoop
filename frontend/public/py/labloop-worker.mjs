// LabLoop in the browser.
//
// This runs the project's own Python package -- the same intake.py, surrogate.py
// and server.py the local API uses -- under Pyodide in a worker thread. The model
// is not reimplemented in JavaScript; only storage is swapped, from files on disk
// to a dict the page persists to localStorage.

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.mjs";

// Everything labloop imports at module scope. Listed rather than sniffed from the
// source so a missing wheel fails here, loudly, instead of at the first GP fit.
const PACKAGES = ["numpy", "scipy", "scikit-learn", "pandas"];

const BOOTSTRAP = `
import json, sys
sys.path.insert(0, "/labloop_pkg")

from labloop import server
from labloop.webdata import summary

# -- storage, swapped ------------------------------------------------------
# server.py reaches the filesystem through exactly three functions. Replacing
# them is the whole browser port: every rule about round order, undo and what
# counts as entered stays where it already lives.
_STORE = {}

def _read(run_id):
    if not server.RUN_ID.match(run_id):
        raise server.Problem(400, "not a run id: %r" % run_id)
    if run_id not in _STORE:
        raise server.Problem(404, "no run called %r" % run_id)
    return json.loads(_STORE[run_id])

def _write(state):
    state["updated"] = server._now()
    _STORE[state["id"]] = json.dumps(state)

def _all():
    out = [json.loads(v) for v in _STORE.values()]
    return sorted(out, key=lambda s: s.get("updated", s.get("created", "")), reverse=True)

server.read_state = _read
server.write_state = _write
server.all_states = _all

def _load(saved):
    _STORE.clear()
    for k, v in (saved or {}).items():
        _STORE[str(k)] = v

def _dump():
    return dict(_STORE)

# -- the operations --------------------------------------------------------
def handle(op, payload):
    """Mirror the HTTP API, minus HTTP. Errors come back as data, not tracebacks."""
    try:
        if op == "template":
            data = {"spec": server.TEMPLATE}
        elif op == "list":
            data = [summary(s) for s in server.all_states()]
        elif op == "get":
            data = server.view(server.read_state(payload["id"]))
        elif op == "create":
            data = server.create(payload)
        elif op == "enterResults":
            data = server.enter_results(payload["id"], payload)
        elif op == "undo":
            data = server.undo_last(payload["id"])
        elif op == "remove":
            server._STORE_remove(payload["id"])
            data = {"ok": True}
        else:
            raise server.Problem(400, "unknown operation %r" % op)
        return json.dumps({"ok": True, "data": data, "store": _dump()})
    except server.Problem as e:
        return json.dumps({"ok": False, "status": e.status, "error": e.message})
    except (ValueError, KeyError) as e:
        # A bad run definition is the user's mistake, not a crash.
        return json.dumps({"ok": False, "status": 400, "error": str(e)})

def _remove(run_id):
    if not server.RUN_ID.match(run_id):
        raise server.Problem(400, "not a run id: %r" % run_id)
    if _STORE.pop(run_id, None) is None:
        raise server.Problem(404, "no run called %r" % run_id)

server._STORE_remove = _remove
`;

let pyodide = null;

function progress(stage, detail) {
  self.postMessage({ type: "progress", stage, detail });
}

async function boot(saved) {
  if (pyodide) return pyodide;

  progress("runtime", "Downloading the Python runtime");
  const { loadPyodide } = await import(PYODIDE);
  pyodide = await loadPyodide({ indexURL: PYODIDE.replace("pyodide.mjs", "") });

  progress("packages", "Downloading numpy, scipy, scikit-learn, pandas");
  await pyodide.loadPackage(PACKAGES);

  progress("labloop", "Unpacking labloop");
  const zip = await fetch(new URL("./labloop.zip", import.meta.url));
  if (!zip.ok) throw new Error(`could not fetch labloop.zip (${zip.status})`);
  pyodide.unpackArchive(await zip.arrayBuffer(), "zip", {
    extractDir: "/labloop_pkg",
  });

  progress("start", "Starting the model");
  await pyodide.runPythonAsync(BOOTSTRAP);
  pyodide.globals.get("_load")(pyodide.toPy(saved || {}));

  progress("ready", "Ready");
  return pyodide;
}

self.onmessage = async (event) => {
  const { id, op, payload, saved } = event.data;
  try {
    const py = await boot(saved);
    if (op === "boot") {
      self.postMessage({ id, ok: true, data: null });
      return;
    }
    const raw = py.globals.get("handle")(op, py.toPy(payload ?? {}));
    self.postMessage({ id, ...JSON.parse(raw) });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      status: 500,
      error: error?.message ?? String(error),
    });
  }
};
