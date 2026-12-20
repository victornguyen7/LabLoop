"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { api, ApiError } from "@/lib/api";
import type { RunSpec, VariableSpec } from "@/lib/types";

/* Define a run and hand it to the model. This form posts to the Python API and
 * nothing in it is decorative: every field below reaches the condition pool, the
 * objective or the batch. The read-only panel it replaced echoed its own state.
 *
 * The description is a label carried onto the bench plan. It is not parsed into
 * variables -- guessing a chemist's ranges out of prose is how you get a plate
 * nobody can run, so ranges and levels are declared. */

const EMPTY_CONTINUOUS: VariableSpec = {
  name: "",
  kind: "continuous",
  low: 0,
  high: 1,
  steps: 7,
};
const EMPTY_CATEGORICAL: VariableSpec = { name: "", kind: "categorical", levels: [] };

function poolSize(vars: VariableSpec[]): number {
  return vars.reduce((n, v) => {
    const levels =
      v.kind === "continuous" ? Math.max(2, Number(v.steps) || 0) : (v.levels?.length ?? 0);
    return n * (levels || 1);
  }, 1);
}

export function SetupForm() {
  const router = useRouter();

  const [spec, setSpec] = useState<RunSpec | null>(null);
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The template is the server's, so the example a scientist edits and the example
  // the CLI documents cannot drift apart.
  useEffect(() => {
    api
      .template()
      .then((t) => setSpec(t.spec))
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, []);

  if (error && !spec) {
    return (
      <Card title="Cannot reach the API" tone="sage">
        <p className="text-sm text-ink-2">{error}</p>
        <pre className="mt-3 overflow-x-auto rounded-md bg-paper-2 p-3 font-mono text-xs">
          uv run labloop-server
        </pre>
      </Card>
    );
  }
  if (!spec) {
    return <Card title="Loading">
      <p className="text-sm text-ink-2">Fetching the run template…</p>
    </Card>;
  }

  const vars = spec.variables;
  const pool = poolSize(vars);
  const nSeed = 2 * vars.length;

  function patch(p: Partial<RunSpec>) {
    setSpec((s) => (s ? { ...s, ...p } : s));
  }
  function patchVar(i: number, p: Partial<VariableSpec>) {
    setSpec((s) =>
      s ? { ...s, variables: s.variables.map((v, k) => (k === i ? { ...v, ...p } : v)) } : s,
    );
  }
  function addVar(kind: VariableSpec["kind"]) {
    setSpec((s) =>
      s
        ? {
            ...s,
            variables: [
              ...s.variables,
              kind === "continuous" ? { ...EMPTY_CONTINUOUS } : { ...EMPTY_CATEGORICAL },
            ],
          }
        : s,
    );
  }
  function dropVar(i: number) {
    setSpec((s) => (s ? { ...s, variables: s.variables.filter((_, k) => k !== i) } : s));
  }

  async function submit() {
    if (!spec) return;
    setBusy(true);
    setError(null);
    try {
      const run = await api.createRun(spec, csv.trim() || undefined);
      router.push(`/bench?run=${encodeURIComponent(run.id)}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setBusy(false);
    }
  }

  const named = vars.every((v) => v.name.trim());
  const levelled = vars.every(
    (v) => v.kind === "continuous" || (v.levels?.length ?? 0) >= 2,
  );
  const ranged = vars.every(
    (v) => v.kind === "categorical" || Number(v.high) > Number(v.low),
  );
  const ready =
    spec.title.trim() !== "" &&
    spec.objective.name.trim() !== "" &&
    vars.length > 0 &&
    named &&
    levelled &&
    ranged &&
    pool <= 200_000;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-4">
        <Card title="The experiment" aside="what you are running">
          <div className="space-y-3">
            <Field label="Title">
              <input
                className="field"
                value={spec.title}
                onChange={(e) => patch({ title: e.target.value })}
                placeholder="Amide coupling optimisation"
              />
            </Field>
            <Field label="Description" hint="carried onto the bench plan; not parsed">
              <textarea
                className="field min-h-[72px]"
                value={spec.description ?? ""}
                onChange={(e) => patch({ description: e.target.value })}
                placeholder="4-aminopyridine + benzoic acid, 0.1 mmol scale, 24 h."
              />
            </Field>
          </div>
        </Card>

        <Card title="The goal" aside="what better means">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Measured quantity">
              <input
                className="field"
                value={spec.objective.name}
                onChange={(e) =>
                  patch({ objective: { ...spec.objective, name: e.target.value } })
                }
                placeholder="yield"
              />
            </Field>
            <Field label="Unit">
              <input
                className="field"
                value={spec.objective.unit ?? ""}
                onChange={(e) =>
                  patch({ objective: { ...spec.objective, unit: e.target.value } })
                }
                placeholder="%"
              />
            </Field>
            <Field label="Direction">
              <div className="flex gap-1.5">
                {(["maximise", "minimise"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => patch({ objective: { ...spec.objective, direction: d } })}
                    aria-pressed={spec.objective.direction === d}
                    className={`label flex-1 cursor-pointer rounded-md px-3 py-2 transition-colors duration-200 ${
                      spec.objective.direction === d
                        ? "bg-forest text-sage-2"
                        : "bg-paper-2 hover:bg-sage"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Target" hint="optional — when to stop">
              <input
                className="field"
                type="number"
                value={spec.objective.target ?? ""}
                onChange={(e) =>
                  patch({
                    objective: {
                      ...spec.objective,
                      target: e.target.value === "" ? null : Number(e.target.value),
                    },
                  })
                }
              />
            </Field>
          </div>
        </Card>

        <Card
          title="Variables"
          aside={
            <span className="flex gap-1.5">
              <button
                type="button"
                onClick={() => addVar("continuous")}
                className="label cursor-pointer rounded bg-paper-2 px-2 py-1 hover:bg-sage"
              >
                + range
              </button>
              <button
                type="button"
                onClick={() => addVar("categorical")}
                className="label cursor-pointer rounded bg-paper-2 px-2 py-1 hover:bg-sage"
              >
                + choices
              </button>
            </span>
          }
        >
          <ul className="space-y-3">
            {vars.map((v, i) => (
              <li key={i} className="rounded-lg border border-dashed border-line-2 p-3">
                <div className="flex items-center gap-2">
                  <input
                    className="field flex-1"
                    value={v.name}
                    onChange={(e) => patchVar(i, { name: e.target.value })}
                    placeholder="variable name"
                    aria-label={`Variable ${i + 1} name`}
                  />
                  <span className="label label-muted shrink-0">
                    {v.kind === "continuous" ? "range" : "choices"}
                  </span>
                  <button
                    type="button"
                    onClick={() => dropVar(i)}
                    aria-label={`Remove ${v.name || `variable ${i + 1}`}`}
                    className="label cursor-pointer rounded px-2 py-1 text-ink-2 hover:bg-sage"
                  >
                    ✕
                  </button>
                </div>

                {v.kind === "continuous" ? (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <Field label="Low">
                      <input
                        className="field"
                        type="number"
                        value={v.low ?? 0}
                        onChange={(e) => patchVar(i, { low: Number(e.target.value) })}
                      />
                    </Field>
                    <Field label="High">
                      <input
                        className="field"
                        type="number"
                        value={v.high ?? 1}
                        onChange={(e) => patchVar(i, { high: Number(e.target.value) })}
                      />
                    </Field>
                    <Field label="Steps" hint="grid points">
                      <input
                        className="field"
                        type="number"
                        min={2}
                        value={v.steps ?? 7}
                        onChange={(e) => patchVar(i, { steps: Number(e.target.value) })}
                      />
                    </Field>
                  </div>
                ) : (
                  <div className="mt-2">
                    <Field label="Choices" hint="comma separated">
                      <input
                        className="field"
                        value={(v.levels ?? []).join(", ")}
                        onChange={(e) =>
                          patchVar(i, {
                            levels: e.target.value
                              .split(",")
                              .map((x) => x.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="HATU, EDC, T3P, none"
                      />
                    </Field>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {vars.length === 0 && (
            <p className="text-sm text-ink-2">Add at least one variable to vary.</p>
          )}
        </Card>

        <Card title="Results you already have" aside="optional">
          <p className="mb-2 text-sm text-ink-2">
            Paste a CSV with one column per variable plus a <code>{spec.objective.name}</code>{" "}
            column. Off-grid values snap to the nearest grid point; a value outside a declared
            range is refused rather than quietly clamped, and repeats of one condition are
            averaged — their spread is kept as the bar a round-to-round gain has to clear.
          </p>
          <textarea
            className="field min-h-[120px] font-mono text-xs"
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder={`${vars.map((v) => v.name || "variable").join(",")},${spec.objective.name}`}
            spellCheck={false}
          />
        </Card>
      </div>

      <aside className="space-y-4">
        <Card title="This run" aside="as defined">
          <dl className="space-y-2.5">
            <Row k="Conditions in the pool" v={pool.toLocaleString()} />
            <Row k="Batch size" v={String(spec.batch_size)} />
            <Row
              k="Before the model fits"
              v={`${nSeed} experiments`}
            />
            <Row
              k="Objective"
              v={`${spec.objective.direction} ${spec.objective.name || "—"}`}
            />
          </dl>
          <div className="mt-3 border-t border-line-2 pt-3">
            <Field label="Batch size" hint="wells per round">
              <input
                className="field"
                type="number"
                min={1}
                max={8}
                value={spec.batch_size}
                onChange={(e) => patch({ batch_size: Number(e.target.value) })}
              />
            </Field>
            <p className="label label-muted mt-2 normal-case tracking-normal">
              8 fills one plate column, which is how a plate is actually run.
            </p>
          </div>
        </Card>

        {pool > 200_000 && (
          <Card title="Pool too large" tone="sage">
            <p className="text-sm">
              {pool.toLocaleString()} combinations. Lower the step count on a range or drop a
              variable — the limit is 200,000.
            </p>
          </Card>
        )}

        {error && (
          <Card title="Rejected" tone="sage">
            <p className="text-sm">{error}</p>
          </Card>
        )}

        <button
          type="button"
          disabled={!ready || busy}
          onClick={submit}
          className="label w-full cursor-pointer rounded-md bg-forest px-4 py-3 text-sage-2 transition-colors duration-200 hover:bg-forest-2 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-muted"
        >
          {busy ? "Designing the first batch…" : "Start run → design batch"}
        </button>
        <p className="label label-muted normal-case tracking-normal">
          Nothing is invented: the model only ever learns a number you type back in.
        </p>
      </aside>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label label-muted">
        {label}
        {hint && <span className="ml-1.5 normal-case tracking-normal">({hint})</span>}
      </span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="label label-muted">{k}</dt>
      <dd className="font-mono text-sm tnum">{v}</dd>
    </div>
  );
}
