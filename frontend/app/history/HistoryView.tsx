"use client";

import Link from "next/link";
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

/* History: every run you have done, and a round-by-round walk back through one.
 *
 * This replaced a replay of a single pre-recorded campaign. The scrubber is the same
 * idea -- watch the surface sharpen as the observed set grows -- but it now walks a
 * run the scientist actually did, and the rounds are read-only because the past is. */

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.valueOf())
    ? iso
    : d.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function HistoryView() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [run, setRun] = useState<LiveRun | null>(null);
  const [roundNo, setRoundNo] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRuns(await api.listRuns());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = useCallback(async (id: string) => {
    setOpenId(id);
    setPlaying(false);
    try {
      const r = await api.getRun(id);
      setRun(r);
      setRoundNo(1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  }, []);

  const shownRounds = useMemo(() => run?.rounds ?? [], [run]);

  useEffect(() => {
    if (!playing || shownRounds.length === 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setInterval(
      () =>
        setRoundNo((n) => {
          if (n >= shownRounds.length) {
            setPlaying(false);
            return n;
          }
          return n + 1;
        }),
      reduced ? 400 : 1100,
    );
    return () => clearInterval(id);
  }, [playing, shownRounds.length]);

  async function remove(id: string, title: string) {
    if (!window.confirm(`Delete "${title}" and all its results? This cannot be undone.`)) {
      return;
    }
    await api.remove(id);
    if (openId === id) {
      setOpenId(null);
      setRun(null);
    }
    await refresh();
  }

  const round = run?.rounds[roundNo - 1] ?? null;
  const observed = useMemo(
    () =>
      (run?.rounds ?? [])
        .filter((r) => r.entered && r.number <= roundNo)
        .flatMap((r) => r.picks.map((p) => p.index)),
    [run, roundNo],
  );
  const wells: Well[] = useMemo(() => {
    if (!run) return [];
    return run.rounds
      .filter((r) => r.number <= roundNo)
      .flatMap((r) =>
        r.picks.map((p) => ({
          well: p.well,
          measured: p.measured,
          predicted: p.predicted,
          label: Object.entries(p.condition)
            .map(([k, v]) => `${k} ${v}`)
            .join(" · "),
          round: r.number,
          current: r.number === roundNo,
        })),
      );
  }, [run, roundNo]);

  const curveTo = useMemo(() => {
    if (!run) return [];
    const upto = run.rounds
      .filter((r) => r.entered && r.number <= roundNo)
      .reduce((n, r) => n + r.picks.length, 0);
    return run.curve.slice(0, upto);
  }, [run, roundNo]);

  if (error && runs.length === 0) {
    return (
      <Card title="Cannot reach the API" tone="sage">
        <p className="text-sm text-ink-2">{error}</p>
        <pre className="mt-3 overflow-x-auto rounded-md bg-paper-2 p-3 font-mono text-xs">
          uv run labloop-server
        </pre>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-5xl font-light tracking-tight sm:text-6xl">History</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          Every run, with the conditions proposed, the predictions made at the time, and the
          results entered against them. Open one to walk back through it round by round.
        </p>
      </div>

      <Card title="Your runs" aside={loading ? "loading" : `${runs.length} total`}>
        {runs.length === 0 ? (
          <div>
            <p className="text-sm text-ink-2">
              Nothing yet. Define an experiment and the model designs the first batch.
            </p>
            <Link
              href="/setup"
              className="label mt-3 inline-block cursor-pointer rounded-md bg-forest px-4 py-2.5 text-sage-2 hover:bg-forest-2"
            >
              Define a run
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line-2">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => void open(r.id)}
                  aria-current={openId === r.id ? "true" : undefined}
                  className={`min-w-0 flex-1 cursor-pointer text-left ${
                    openId === r.id ? "" : "hover:opacity-70"
                  }`}
                >
                  <span className="block truncate text-sm font-medium">
                    {openId === r.id ? "▾ " : "▸ "}
                    {r.title}
                  </span>
                  <span className="label label-muted mt-0.5 block normal-case tracking-normal">
                    {r.variables.join(", ")} · {when(r.updated)}
                  </span>
                </button>

                <span className="label label-muted w-28 shrink-0 text-right">
                  {r.experimentsUsed} experiments
                </span>
                <span className="w-24 shrink-0 text-right font-mono text-sm tnum">
                  {r.best === null ? "—" : `${fmt(r.best, 2)}${r.unit}`}
                </span>
                <span className="w-20 shrink-0 text-right">
                  {r.pending ? (
                    <Link
                      href={`/bench?run=${encodeURIComponent(r.id)}`}
                      className="label cursor-pointer rounded bg-forest px-2 py-1 text-sage-2 hover:bg-forest-2"
                    >
                      Continue
                    </Link>
                  ) : (
                    <span className="label label-muted">done</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void remove(r.id, r.title)}
                  aria-label={`Delete ${r.title}`}
                  className="label shrink-0 cursor-pointer rounded px-2 py-1 text-ink-2 hover:bg-sage"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {run && round && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
            <div className="min-w-0">
              <h2 className="text-3xl font-light tracking-tight">{run.title}</h2>
              <p className="label label-muted mt-1 normal-case tracking-normal">
                {run.direction} {run.objective}
                {run.unit ? ` (${run.unit})` : ""} · started {when(run.created)} ·{" "}
                {run.roundsEntered} rounds entered
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  roundNo >= run.rounds.length && !playing
                    ? (setRoundNo(1), setPlaying(true))
                    : setPlaying((p) => !p)
                }
                className="label cursor-pointer rounded-md bg-forest px-4 py-2.5 text-sage-2 hover:bg-forest-2"
              >
                {playing ? "❚❚ Pause" : roundNo >= run.rounds.length ? "↻ Replay" : "▶ Play"}
              </button>
              <Link
                href={`/bench?run=${encodeURIComponent(run.id)}`}
                className="label cursor-pointer rounded-md border border-line bg-paper-2 px-3 py-2.5 hover:bg-sage"
              >
                Open at the bench
              </Link>
            </div>
          </div>

          <Card title="Timeline" aside={`round ${roundNo} of ${run.rounds.length}`}>
            <label htmlFor="scrub" className="sr-only">
              Round
            </label>
            <input
              id="scrub"
              type="range"
              min={1}
              max={run.rounds.length}
              value={roundNo}
              onChange={(e) => {
                setPlaying(false);
                setRoundNo(Number(e.target.value));
              }}
              className="w-full cursor-pointer accent-[var(--color-forest)]"
            />
            <ol className="mt-3 flex gap-1">
              {run.rounds.map((r) => (
                <li key={r.number} className="flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setRoundNo(r.number);
                    }}
                    aria-label={`Round ${r.number}`}
                    className="group w-full cursor-pointer"
                  >
                    <span
                      className="block h-1.5 rounded-full transition-colors duration-200"
                      style={{
                        background:
                          r.number <= roundNo
                            ? r.entered
                              ? "var(--color-forest)"
                              : "var(--color-flag)"
                            : "var(--color-line-2)",
                      }}
                    />
                    <span
                      className={`label mt-1.5 block text-center ${
                        r.number === roundNo ? "" : "label-muted"
                      }`}
                    >
                      {r.number}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>

          <div className="grid gap-4 lg:grid-cols-4">
            <Card title="Experiments" aside="to this round">
              <Stat size="md" value={curveTo.length} caption={`of ${run.poolSize.toLocaleString()}`} />
            </Card>
            <Card title={`Best ${run.objective}`} aside="to this round">
              <Stat
                size="md"
                value={curveTo.length ? fmt(curveTo.at(-1), 2) : "—"}
                unit={run.unit}
              />
            </Card>
            <Card title="Selection" aside="this round">
              <p className="mt-1 text-sm leading-snug">{round.reason}</p>
            </Card>
            <Card title="Filed" aside="round state">
              <p className="mt-1 text-sm leading-snug">
                {round.entered
                  ? `Results entered ${when(round.timestamp)}`
                  : "Proposed, not yet run"}
              </p>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
            <Card
              title="Response surface"
              aside={round.surface ? "GP posterior, as it was" : "no model yet"}
            >
              {round.surface ? (
                <Heatmap
                  slice={run.slice}
                  values={round.surface.mu}
                  picked={round.picks.map((p) => p.index)}
                  observed={observed}
                  min={Math.min(run.scale.min, 0)}
                  max={run.scale.max}
                  unit={run.unit}
                  legendLabel={`predicted ${run.objective}`}
                />
              ) : (
                <SeedNotice />
              )}
            </Card>

            <div className="space-y-4">
              <Card title="Plate" aside="filled to this round">
                <PlateMap
                  wells={wells}
                  unit={run.unit}
                  min={Math.min(run.scale.min, 0)}
                  max={run.scale.max}
                />
              </Card>
              {curveTo.length > 1 && (
                <Card title={`Best ${run.objective} so far`} aside="by experiment">
                  <CurveChart
                    height={180}
                    showBands={false}
                    xLabel="experiments"
                    yLabel={run.objective}
                    unit={run.unit}
                    series={[
                      {
                        key: "best",
                        label: "",
                        colour: POLICY_META.labloop.colour,
                        dash: "none",
                        mean: curveTo,
                      },
                    ]}
                    refLines={
                      run.target !== null
                        ? [
                            {
                              value: run.target,
                              label: `target ${run.target}${run.unit}`,
                              style: "dash",
                            },
                          ]
                        : []
                    }
                  />
                </Card>
              )}
            </div>
          </div>

          <RoundEntry
            round={round}
            varNames={run.variables.map((v) => v.name)}
            objective={run.objective}
            unit={run.unit}
          />
        </>
      )}
    </div>
  );
}
