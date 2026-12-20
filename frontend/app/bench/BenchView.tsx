"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CurveChart } from "@/components/CurveChart";
import { Heatmap } from "@/components/Heatmap";
import { PlateMap, type Well } from "@/components/PlateMap";
import { RoundEntry } from "@/components/RoundEntry";
import { Card } from "@/components/ui/Card";
import { SeedNotice } from "@/components/ui/SeedNotice";
import { Stat } from "@/components/ui/Stat";
import { api, ApiError } from "@/lib/api";
import { POLICY_META, fmt } from "@/lib/format";
import type { LiveRun, RunSummary } from "@/lib/types";

/* The bench: one round at a time, and the whole run at once.
 *
 * The pending batch sits at the top because it is the only thing a scientist can act
 * on. Everything below it is the overall view, filling in as rounds are entered. */

export function BenchView() {
  const params = useSearchParams();
  const router = useRouter();
  const wanted = params.get("run");

  const [run, setRun] = useState<LiveRun | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<number | null>(null);
  const [layer, setLayer] = useState<"mu" | "sd">("mu");

  const load = useCallback(
    async (id?: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const list = await api.listRuns();
        setRuns(list);
        const pick = id ?? list[0]?.id;
        if (!pick) {
          setRun(null);
          return;
        }
        setRun(await api.getRun(pick));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(wanted);
  }, [wanted, load]);

  const pending = run?.rounds.find((r) => !r.entered) ?? null;
  const entered = useMemo(() => run?.rounds.filter((r) => r.entered) ?? [], [run]);

  // Which round the surface and plate are showing. Defaults to the live one.
  const shownNumber = viewing ?? pending?.number ?? entered.at(-1)?.number ?? 1;
  const shown = run?.rounds.find((r) => r.number === shownNumber) ?? null;

  const wells: Well[] = useMemo(() => {
    if (!run) return [];
    return run.rounds
      .filter((r) => r.number <= shownNumber)
      .flatMap((r) =>
        r.picks.map((p) => ({
          well: p.well,
          measured: p.measured,
          predicted: p.predicted,
          label: Object.entries(p.condition)
            .map(([k, v]) => `${k} ${v}`)
            .join(" · "),
          round: r.number,
          current: r.number === shownNumber,
        })),
      );
  }, [run, shownNumber]);

  const observed = useMemo(
    () => entered.flatMap((r) => r.picks.map((p) => p.index)),
    [entered],
  );

  const sdMax = useMemo(() => {
    const flat = shown?.surface?.sd.flat().filter((v): v is number => v !== null) ?? [];
    return flat.length ? Math.max(...flat) : 1;
  }, [shown]);

  async function fileResults(values: number[]) {
    if (!run || !pending) return;
    const next = await api.enterResults(run.id, pending.number, values);
    setRun(next);
    setViewing(null);
    setRuns(await api.listRuns());
  }

  async function undo() {
    if (!run) return;
    setRun(await api.undo(run.id));
    setViewing(null);
  }

  if (loading && !run) {
    return <Card title="Loading"><p className="text-sm text-ink-2">Reading your runs…</p></Card>;
  }

  if (error && !run) {
    return (
      <Card title="Cannot reach the API" tone="sage">
        <p className="text-sm text-ink-2">{error}</p>
        <pre className="mt-3 overflow-x-auto rounded-md bg-paper-2 p-3 font-mono text-xs">
          uv run labloop-server
        </pre>
      </Card>
    );
  }

  if (!run) {
    return (
      <Card title="No runs yet">
        <p className="text-sm text-ink-2">
          Define an experiment and the model will design the first batch.
        </p>
        <Link
          href="/setup"
          className="label mt-3 inline-block cursor-pointer rounded-md bg-forest px-4 py-2.5 text-sage-2 hover:bg-forest-2"
        >
          Define a run
        </Link>
      </Card>
    );
  }

  const unit = run.unit;
  const scaleMin = Math.min(run.scale.min, 0);
  const scaleMax = run.scale.max;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-4xl font-light tracking-tight sm:text-5xl">{run.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-2">
            {run.description || "No description."}
          </p>
          <p className="label label-muted mt-2 normal-case tracking-normal">
            {run.direction} {run.objective}
            {unit ? ` (${unit})` : ""}
            {run.target !== null ? ` · target ${run.target}${unit}` : ""} · batch{" "}
            {run.batchSize} · pool {run.poolSize.toLocaleString()}
          </p>
        </div>

        {runs.length > 1 && (
          <label className="label label-muted">
            Run
            <select
              className="field mt-1"
              value={run.id}
              onChange={(e) => router.push(`/bench?run=${encodeURIComponent(e.target.value)}`)}
            >
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} — {r.experimentsUsed} experiments
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* ---- the step: the only thing that can be acted on ---- */}
      {pending ? (
        <RoundEntry
          round={pending}
          varNames={run.variables.map((v) => v.name)}
          objective={run.objective}
          unit={unit}
          seedRound={run.experimentsUsed < run.nSeed}
          nSeed={run.nSeed}
          onFile={fileResults}
        />
      ) : (
        <Card title="Run complete" tone="sage" aside="no batch pending">
          <p className="text-sm">
            Every proposed batch has results. The pool is exhausted or the run was undone back
            to the start.
          </p>
        </Card>
      )}

      {run.goalReached && (
        <Card title="Goal met" tone="forest" aside={`target ${run.target}${unit}`}>
          <p className="text-sm text-sage-2">
            A condition you have already run clears the target. Stopping here is a legitimate
            answer — the next batch looks for better, it is not required.
          </p>
        </Card>
      )}

      {/* ---- the overall view ---- */}
      <div className="grid gap-4 lg:grid-cols-4">
        <Card title="Experiments used" aside="entered">
          <Stat
            size="md"
            value={run.experimentsUsed}
            caption={`of ${run.poolSize.toLocaleString()} possible`}
          />
        </Card>
        <Card title="Rounds entered" aside="so far">
          <Stat size="md" value={run.roundsEntered} caption={`batch of ${run.batchSize}`} />
        </Card>
        <Card title={`Best ${run.objective}`} aside="measured">
          <Stat
            size="md"
            value={run.best ? fmt(run.best.value, 2) : "—"}
            unit={unit}
            caption={
              run.target !== null && run.best
                ? `target ${run.target}${unit}`
                : "nothing entered yet"
            }
          />
        </Card>
        <Card title="Model state" aside={shown?.surface ? "fitted" : "seed"}>
          <Stat
            size="md"
            value={shown?.surface ? "GP" : "—"}
            caption={
              shown?.surface
                ? "refit on your results only"
                : `needs ${run.nSeed} experiments`
            }
          />
        </Card>
      </div>

      {run.best && (
        <Card title="Best condition so far" aside={`after ${run.best.experiments} experiments`}>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {Object.entries(run.best.condition).map(([k, v]) => (
              <div key={k}>
                <div className="label label-muted">{k}</div>
                <div className="font-mono text-sm">{v}</div>
              </div>
            ))}
            <div>
              <div className="label label-muted">{run.objective}</div>
              <div className="font-mono text-sm">
                {fmt(run.best.value, 2)}
                {unit}
              </div>
            </div>
          </div>
          <Gain run={run} unit={unit} />
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="label label-muted">Showing round</span>
        {run.rounds.map((r) => (
          <button
            key={r.number}
            type="button"
            onClick={() => setViewing(r.number)}
            aria-current={r.number === shownNumber ? "true" : undefined}
            className={`label h-8 w-8 cursor-pointer rounded-md transition-colors duration-200 ${
              r.number === shownNumber
                ? "bg-forest text-sage-2"
                : r.entered
                  ? "bg-paper-2 hover:bg-sage"
                  : "border border-dashed border-flag bg-paper-2 hover:bg-sage"
            }`}
          >
            {r.number}
          </button>
        ))}
        {entered.length > 0 && (
          <button
            type="button"
            onClick={undo}
            className="label ml-2 cursor-pointer rounded-md border border-line bg-paper-2 px-3 py-2 hover:bg-sage"
          >
            ↩ Undo round {entered.at(-1)?.number}
          </button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Plate map" aside="one column per round">
          <PlateMap wells={wells} unit={unit} min={scaleMin} max={scaleMax} />
        </Card>

        <Card
          title="Response surface"
          aside={
            <span className="flex gap-1.5">
              {(["mu", "sd"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLayer(k)}
                  className={`label cursor-pointer rounded px-2 py-1 transition-colors duration-200 ${
                    layer === k ? "bg-forest text-sage-2" : "bg-paper-2 hover:bg-sage"
                  }`}
                >
                  {k === "mu" ? "Predicted" : "Uncertainty"}
                </button>
              ))}
            </span>
          }
        >
          {shown?.surface ? (
            <Heatmap
              slice={run.slice}
              values={layer === "mu" ? shown.surface.mu : shown.surface.sd}
              picked={shown.picks.map((p) => p.index)}
              observed={observed}
              min={layer === "mu" ? scaleMin : 0}
              max={layer === "mu" ? scaleMax : Math.ceil(sdMax)}
              unit={layer === "mu" ? unit : ""}
              legendLabel={
                layer === "mu" ? `predicted ${run.objective}` : "posterior sd"
              }
            />
          ) : (
            <SeedNotice />
          )}
          <p className="label label-muted mt-3 normal-case tracking-normal">
            {run.slice.rowVar} against {run.slice.colVar}
            {Object.keys(run.slice.fixed).length > 0 && (
              <>
                , holding{" "}
                {Object.entries(run.slice.fixed)
                  .map(([k, v]) => `${k} = ${v}`)
                  .join(", ")}
              </>
            )}
          </p>
        </Card>
      </div>

      {run.curve.length > 1 && (
        <Card title={`Best ${run.objective} so far`} aside="by experiment">
          <CurveChart
            height={240}
            showBands={false}
            xLabel="experiments entered"
            yLabel={`best ${run.objective}${unit ? ` (${unit})` : ""}`}
            unit={unit}
            series={[
              {
                key: "best",
                label: "",
                colour: POLICY_META.labloop.colour,
                dash: "none",
                mean: run.curve,
              },
            ]}
            refLines={
              run.target !== null
                ? [{ value: run.target, label: `target ${run.target}${unit}`, style: "dash" }]
                : []
            }
          />
        </Card>
      )}

      <Card title="What the model knows" aside="plain words">
        <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink-2">
          {run.report}
        </pre>
      </Card>
    </div>
  );
}

/* Is the gain real? The GP's error bars are the model's uncertainty about a condition
 * it has never run; this is the assay's uncertainty about one that was run twice. A
 * gain smaller than that spread is not a result, and saying so is the whole point --
 * keeping the best *measured* well selects for lucky error as well as real quality
 * (see the noise study on /compare). */

function Gain({ run, unit }: { run: LiveRun; unit: string }) {
  if (run.lastGain === null) return null;
  const sd = run.spread?.sd ?? null;
  const real = sd !== null && run.lastGain > sd;

  return (
    <p className="label label-muted mt-4 border-t border-line-2 pt-3 normal-case tracking-normal">
      Last round gained{" "}
      <span className="font-mono text-ink tnum">
        {fmt(run.lastGain, 2)}
        {unit}
      </span>
      {sd === null ? (
        <>
          , and no condition has been entered twice, so there is no replicate spread to
          judge it against. Re-run one condition a few times and enter those rows to
          measure it.
        </>
      ) : (
        <>
          , against a replicate spread of{" "}
          <span className="font-mono text-ink tnum">
            ±{fmt(sd, 2)}
            {unit}
          </span>{" "}
          ({run.spread?.measurements} measurements of {run.spread?.conditions}{" "}
          {run.spread?.conditions === 1 ? "condition" : "conditions"}).{" "}
          <span className={real ? "text-ink" : "text-flag"}>
            {real
              ? "Bigger than the assay's own noise, so it is a real gain."
              : "Smaller than the assay's own noise — not distinguishable from a re-run of the same condition."}
          </span>
        </>
      )}
    </p>
  );
}
