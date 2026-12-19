"use client";

import { useEffect, useMemo, useState } from "react";

import { CurveChart } from "@/components/CurveChart";
import { Heatmap } from "@/components/Heatmap";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { POLICY_META, fmt } from "@/lib/format";
import type { CampaignData } from "@/lib/types";

export function ReplayView({ c }: { c: CampaignData }) {
  const [roundNo, setRoundNo] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [showTruth, setShowTruth] = useState(false);

  const round = c.rounds[roundNo - 1];
  const atEnd = roundNo === c.rounds.length;

  useEffect(() => {
    if (!playing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setInterval(
      () =>
        setRoundNo((n) => {
          if (n >= c.rounds.length) {
            setPlaying(false);
            return n;
          }
          return n + 1;
        }),
      reduced ? 400 : 1100,
    );
    return () => clearInterval(id);
  }, [playing, c.rounds.length]);

  const observed = useMemo(
    () => c.rounds.slice(0, roundNo).flatMap((r) => r.picks.map((p) => p.index)),
    [c.rounds, roundNo],
  );

  const values = showTruth
    ? c.slice.truth
    : (round.surface?.mu ?? null);

  const bestCurve = c.rounds.slice(0, roundNo).map((r) => r.bestSoFar);

  function restart() {
    setShowTruth(false);
    setRoundNo(1);
    setPlaying(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Replay</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-2">
            Every round the model is thrown away and refit on only the experiments run so far.
            Watch the surface sharpen as the observed set grows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (atEnd && !playing ? restart() : setPlaying((p) => !p))}
            className="label cursor-pointer rounded-md bg-forest px-4 py-2.5 text-sage-2 transition-colors duration-200 hover:bg-forest-2"
          >
            {playing ? "❚❚ Pause" : atEnd ? "↻ Replay" : "▶ Play"}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setRoundNo(1);
              setShowTruth(false);
            }}
            className="label cursor-pointer rounded-md border border-line bg-paper-2 px-3 py-2.5 transition-colors duration-200 hover:bg-sage"
          >
            Reset
          </button>
        </div>
      </div>

      <Card title="Timeline" aside={`round ${roundNo} of ${c.rounds.length}`}>
        <label htmlFor="scrub" className="sr-only">
          Round
        </label>
        <input
          id="scrub"
          type="range"
          min={1}
          max={c.rounds.length}
          value={roundNo}
          onChange={(e) => {
            setPlaying(false);
            setRoundNo(Number(e.target.value));
          }}
          className="w-full cursor-pointer accent-[var(--color-forest)]"
        />
        <ol className="mt-3 flex gap-1">
          {c.rounds.map((r) => {
            const done = r.number <= roundNo;
            return (
              <li key={r.number} className="flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setRoundNo(r.number);
                  }}
                  aria-label={`Round ${r.number}, best ${fmt(r.bestSoFar)} percent`}
                  className="group w-full cursor-pointer"
                >
                  <span
                    className="block h-1.5 rounded-full transition-colors duration-200"
                    style={{
                      background: done ? "var(--color-forest)" : "var(--color-line-2)",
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
            );
          })}
        </ol>
      </Card>

      <div className="grid gap-4 lg:grid-cols-4">
        <Card title="Experiments" aside="spent">
          <Stat size="md" value={round.experimentsUsed} caption={`of ${c.poolSize.toLocaleString()}`} />
        </Card>
        <Card title="Best so far" aside="measured">
          <Stat size="md" value={fmt(round.bestSoFar)} unit="%" />
        </Card>
        <Card title="Selection" aside="this round">
          <p className="mt-1 text-sm leading-snug">{round.reason}</p>
        </Card>
        <Card title="Reveal" aside="ground truth" tone={showTruth ? "sage" : "paper"}>
          <button
            type="button"
            disabled={!atEnd}
            onClick={() => setShowTruth((s) => !s)}
            className="label mt-1 w-full cursor-pointer rounded-md bg-forest px-3 py-2.5 text-sage-2 transition-colors duration-200 hover:bg-forest-2 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-muted"
          >
            {showTruth ? "Hide true surface" : "Reveal true surface"}
          </button>
          <p className="label label-muted mt-2 normal-case tracking-normal">
            {atEnd
              ? "Compare what the model believed with what was there."
              : "Unlocks at the final round."}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Card
          title={showTruth ? "True response surface" : "Predicted response surface"}
          aside={
            showTruth
              ? "sealed until now"
              : round.surface
                ? "GP posterior mean"
                : "no model yet"
          }
        >
          {values ? (
            <Heatmap
              slice={c.slice}
              values={values}
              picked={round.picks.map((p) => p.index)}
              observed={observed}
              legendLabel={showTruth ? "measured yield" : "predicted yield"}
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-paper-2 text-center">
              <p className="label">Round 1 — space-filling seed design</p>
              <p className="label label-muted max-w-xs normal-case tracking-normal">
                Nothing is fitted until there are 2× as many points as variables. Without this
                the first batch is nonsense.
              </p>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Best so far" aside="by round">
            <CurveChart
              height={200}
              showBands={false}
              xLabel="round"
              yLabel="best yield (%)"
              yMin={0}
              yMax={105}
              series={[
                {
                  key: "best",
                  label: "",
                  colour: POLICY_META.labloop.colour,
                  dash: "none",
                  mean: bestCurve,
                },
              ]}
              refLines={[{ value: c.optimum, label: `optimum ${fmt(c.optimum, 0)}%`, style: "dash" }]}
            />
          </Card>

          <Card title={`Round ${round.number} batch`} aside={`${round.picks.length} wells`}>
            <ul className="divide-y divide-line-2">
              {round.picks.map((p) => (
                <li key={p.index} className="flex items-center gap-2 py-1.5">
                  <span className="font-mono text-[11px] text-muted">{p.well}</span>
                  <span className="flex-1 truncate text-xs">
                    {p.condition[c.slice.rowVar]} · {p.condition[c.slice.colVar]}
                  </span>
                  <span className="font-mono text-[11px] text-muted tnum">
                    {p.predicted === null ? "—" : fmt(p.predicted)}
                  </span>
                  <span className="w-12 text-right font-mono text-[11px] tnum">
                    {fmt(p.measured)}%
                  </span>
                </li>
              ))}
            </ul>
            <div className="label label-muted mt-2 flex justify-between border-t border-line-2 pt-2">
              <span>well · condition</span>
              <span>predicted · measured</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
