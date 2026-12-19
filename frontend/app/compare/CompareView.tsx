"use client";

import { useState } from "react";

import { CurveChart, type CurveSeries } from "@/components/CurveChart";
import { NoiseAdvantage, NoiseGap } from "@/components/NoiseGap";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { POLICY_META, fmt } from "@/lib/format";
import type { BenchmarkData, CampaignData, NoiseData } from "@/lib/types";

type Mode = "absolute" | "delta";

export function CompareView({
  b,
  c,
  n,
}: {
  b: BenchmarkData;
  c: CampaignData;
  n: NoiseData;
}) {
  const [mode, setMode] = useState<Mode>("absolute");

  const baseline = b.series.find((s) => s.policy === "random");
  const labloop = b.series.find((s) => s.policy === "labloop");

  const absolute: CurveSeries[] = b.series.map((s) => ({
    key: s.policy,
    label: POLICY_META[s.policy]?.label ?? s.policy,
    colour: POLICY_META[s.policy]?.colour ?? "#444",
    dash: POLICY_META[s.policy]?.dash ?? "none",
    mean: s.mean,
    sd: s.sd,
  }));

  // Difference against random, the only baseline that uses no model at all.
  const delta: CurveSeries[] = b.series
    .filter((s) => s.policy !== "random")
    .map((s) => ({
      key: s.policy,
      label: `${POLICY_META[s.policy]?.label ?? s.policy} − Random`,
      colour: POLICY_META[s.policy]?.colour ?? "#444",
      dash: POLICY_META[s.policy]?.dash ?? "none",
      mean: s.mean.map((v, i) => v - (baseline?.mean[i] ?? 0)),
    }));

  // Round-on-round gain within the single replayed campaign.
  const gains = c.rounds.map((r, i) => ({
    round: r.number,
    gain: i === 0 ? r.bestSoFar : r.bestSoFar - c.rounds[i - 1].bestSoFar,
  }));
  const maxGain = Math.max(...gains.map((g) => g.gain), 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Compare</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-2">
            Every policy runs through the identical loop against the identical sealed oracle.
            Only how the batch is chosen differs — that is what makes this a comparison and not
            three different programs.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(["absolute", "delta"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`label cursor-pointer rounded-md px-3 py-2.5 transition-colors duration-200 ${
                mode === m ? "bg-forest text-sage-2" : "bg-paper-2 hover:bg-sage"
              }`}
            >
              {m === "absolute" ? "Best so far" : "Difference vs random"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        {b.series.map((s) => (
          <Card
            key={s.policy}
            title={POLICY_META[s.policy]?.label ?? s.policy}
            aside={`${s.reached}/${s.seeds} reached`}
            tone={s.policy === "labloop" ? "sage" : "paper"}
          >
            <Stat size="md" value={fmt(s.final)} unit="%" caption={`± ${fmt(s.finalSd)} across seeds`} />
            <div className="mt-4 border-t border-line-2 pt-2.5">
              <div className="flex justify-between">
                <span className="label label-muted">Median to target</span>
                <span className="font-mono text-[11px] tnum">
                  {s.medianToTarget === null ? `>${b.nExperiments}` : fmt(s.medianToTarget, 0)}
                </span>
              </div>
              <p className="label label-muted mt-1.5 normal-case tracking-normal">
                {POLICY_META[s.policy]?.note}
              </p>
            </div>
          </Card>
        ))}

        <Card title="Headline" tone="forest">
          <Stat
            size="md"
            value={labloop?.medianToTarget === null ? "—" : fmt(labloop?.medianToTarget ?? null, 0)}
            caption="experiments to within 5% of optimum"
            onDark
          />
          <p className="label mt-4 border-t border-forest-2 pt-2.5 text-sage normal-case tracking-normal">
            A full factorial screen is {b.poolSize.toLocaleString()} reactions.
          </p>
        </Card>
      </div>

      <Card
        title={mode === "absolute" ? "Best outcome against experiments used" : "Advantage over random"}
        aside={`${b.seeds} seeds · mean${mode === "absolute" ? " ± sd" : ""}`}
      >
        <CurveChart
          height={360}
          series={mode === "absolute" ? absolute : delta}
          showBands={mode === "absolute"}
          yLabel={
            mode === "absolute"
              ? `best ${b.objective} so far (%)`
              : "percentage points above random"
          }
          refLines={
            mode === "absolute"
              ? [
                  { value: b.optimum, label: `optimum ${fmt(b.optimum, 0)}%`, style: "dash" },
                  { value: b.target, label: `within 5% (${fmt(b.target, 0)}%)`, style: "dot" },
                ]
              : [{ value: 0, label: "random baseline", style: "dash" }]
          }
        />

        <details className="mt-4 border-t border-line pt-3">
          <summary className="label cursor-pointer">Data table</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="label py-2 pr-4 text-left">
                    Policy
                  </th>
                  <th scope="col" className="label py-2 pr-4 text-right">
                    Final mean
                  </th>
                  <th scope="col" className="label py-2 pr-4 text-right">
                    SD
                  </th>
                  <th scope="col" className="label py-2 pr-4 text-right">
                    Reached target
                  </th>
                  <th scope="col" className="label py-2 text-right">
                    Median to target
                  </th>
                </tr>
              </thead>
              <tbody>
                {b.series.map((s) => (
                  <tr key={s.policy} className="border-b border-line-2 last:border-0">
                    <td className="py-1.5 pr-4 text-xs">{POLICY_META[s.policy]?.label}</td>
                    <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                      {fmt(s.final)}%
                    </td>
                    <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                      {fmt(s.finalSd)}
                    </td>
                    <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                      {s.reached}/{s.seeds}
                    </td>
                    <td className="py-1.5 text-right font-mono text-xs tnum">
                      {s.medianToTarget === null ? `>${b.nExperiments}` : fmt(s.medianToTarget, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <Card
        title="What a noisy readout does"
        aside={`${n.seeds} seeds · ${n.nExperiments} experiments`}
      >
        <p className="mb-4 max-w-3xl text-sm text-ink-2">
          Every number above assumes a clean readout. It is the one assumption a real plate
          breaks, so here is the same loop run against a noisy one. <strong className="font-medium">Reported</strong> is
          the best value the campaign measured — what you would read off the screen.{" "}
          <strong className="font-medium">Actual</strong> is what that same condition gives when
          you re-run it. Keeping the maximum of many noisy wells selects for lucky error as well
          as genuine quality, so the two come apart.
        </p>

        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[3fr_2fr]">
          <div>
            <h3 className="label mb-2.5">Reported against actual</h3>
            <NoiseGap n={n} />
          </div>
          <div>
            <h3 className="label mb-2.5">Advantage over random</h3>
            <NoiseAdvantage n={n} />
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card title="Gain per round" aside="this campaign">
          <ul className="space-y-1.5">
            {gains.map((g) => (
              <li key={g.round} className="flex items-center gap-3">
                <span className="label label-muted w-6 shrink-0">{g.round}</span>
                <span className="h-4 flex-1 rounded-sm bg-paper-2">
                  <span
                    className="block h-4 rounded-sm bg-forest"
                    style={{ width: `${(g.gain / maxGain) * 100}%` }}
                  />
                </span>
                <span className="w-14 shrink-0 text-right font-mono text-[11px] tnum">
                  +{fmt(g.gain)}
                </span>
              </li>
            ))}
          </ul>
          <p className="label label-muted mt-3 border-t border-line-2 pt-2.5 normal-case tracking-normal">
            Most of the gain lands early; later rounds buy smaller, harder improvements.
          </p>
        </Card>

        <Card title="How to read this" tone="sage">
          <ul className="space-y-2.5 text-sm leading-snug">
            <li>
              <strong className="font-medium">Reached target</strong> is the honest headline.
              A median taken over only the seeds that arrived would rank random fastest, because
              its few lucky runs get credited and its failures dropped.
            </li>
            <li>
              <strong className="font-medium">Greedy is close.</strong> On this dataset the
              posterior uncertainty is nearly flat across the pool, so expected improvement
              ranks conditions almost the same way as the predicted mean until the model has
              ~50 points. The two separate only late.
            </li>
            <li>
              <strong className="font-medium">A noisy readout breaks this.</strong> At a plate
              noise of sd 2 the loop reports a yield it cannot reproduce, and past roughly sd 18
              it does worse than random sampling. That is the failure mode, measured rather than
              asserted.
            </li>
            <li>
              <strong className="font-medium">HTE tables skew high.</strong> These screens were
              not designed for condition optimisation, so every policy looks good early. The
              interesting region is the top few percent.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
