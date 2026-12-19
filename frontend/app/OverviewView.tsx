"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { api, ApiError } from "@/lib/api";
import { POLICY_META, fmt } from "@/lib/format";
import type { BenchmarkData, RunSummary } from "@/lib/types";

/* Overview: your runs first, the published-data benchmark second.
 *
 * The two are kept visibly apart. The benchmark is a 20-seed sweep over a sealed
 * dataset and is the project's evidence; a run on this page is one campaign with no
 * ground truth to score against. Presenting them as one number would be the sort of
 * blur the benchmark exists to avoid. */

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.valueOf())
    ? iso
    : d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function OverviewView({ benchmark }: { benchmark: BenchmarkData }) {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listRuns()
      .then(setRuns)
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, []);

  const waiting = runs?.filter((r) => r.pending) ?? [];
  const experiments = runs?.reduce((n, r) => n + r.experimentsUsed, 0) ?? 0;
  const labloop = benchmark.series.find((s) => s.policy === "labloop");
  const random = benchmark.series.find((s) => s.policy === "random");
  const uplift = labloop && random ? labloop.final - random.final : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Overview</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-2">
            Define an experiment, run the batch it designs, type the results back in. Each round
            refits on what you have measured and nothing else.
          </p>
        </div>
        <Link
          href="/setup"
          className="label cursor-pointer rounded-md bg-forest px-4 py-3 text-sage-2 transition-colors duration-200 hover:bg-forest-2"
        >
          + New run
        </Link>
      </div>

      {error && (
        <Card title="Cannot reach the API" tone="sage">
          <p className="text-sm text-ink-2">{error}</p>
          <pre className="mt-3 overflow-x-auto rounded-md bg-paper-2 p-3 font-mono text-xs">
            uv run labloop-server
          </pre>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-4">
        <Card title="Your runs" aside={runs ? "tracked" : "loading"}>
          <Stat size="md" value={runs?.length ?? "—"} caption="on this machine" />
        </Card>
        <Card title="Experiments entered" aside="all runs">
          <Stat size="md" value={experiments} caption="results you typed in" />
        </Card>
        <Card title="Awaiting results" aside="batches">
          <Stat
            size="md"
            value={waiting.length}
            caption={waiting.length ? "a plate is designed and waiting" : "nothing pending"}
          />
        </Card>
        <Card tone="forest" title="Go to">
          <ul className="mt-3 space-y-2">
            {[
              { href: "/setup", label: "Define a new run" },
              { href: "/bench", label: "Open the bench" },
              { href: "/history", label: "Past runs" },
              { href: "/compare", label: "Benchmark evidence" },
            ].map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="label cursor-pointer text-sage-2 transition-opacity duration-200 hover:opacity-70"
                >
                  [↗] {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card
        title="Runs"
        aside={runs?.length ? `${runs.length} total` : undefined}
      >
        {runs === null ? (
          <p className="text-sm text-ink-2">Loading…</p>
        ) : runs.length === 0 ? (
          <div>
            <p className="text-sm text-ink-2">
              No runs yet. Describe an experiment, declare what you can vary, and the model
              designs the first batch — a space-filling one, until there are twice as many
              results as variables to fit anything to.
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
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/bench?run=${encodeURIComponent(r.id)}`}
                    className="block truncate text-sm font-medium hover:opacity-70"
                  >
                    {r.title}
                  </Link>
                  <span className="label label-muted mt-0.5 block normal-case tracking-normal">
                    {r.direction} {r.objective}
                    {r.unit ? ` (${r.unit})` : ""} · {r.variables.join(", ")} · {when(r.updated)}
                  </span>
                </div>
                <span className="label label-muted w-24 shrink-0 text-right">
                  {r.roundsEntered} rounds
                </span>
                <span className="label label-muted w-28 shrink-0 text-right">
                  {r.experimentsUsed} experiments
                </span>
                <span className="w-24 shrink-0 text-right font-mono text-sm tnum">
                  {r.best === null ? "—" : `${fmt(r.best, 2)}${r.unit}`}
                </span>
                <span className="w-24 shrink-0 text-right">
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
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Does the loop actually work?"
        aside={`${benchmark.seeds} seeds · published data`}
        tone="sage"
      >
        <p className="mb-3 max-w-3xl text-sm">
          Your own run has no ground truth to score against — that is what a lab is for. The
          evidence comes from replaying published high-throughput screens, where the answer is
          known and sealed behind the oracle. {benchmark.headline}
        </p>
        <div className="space-y-1.5 border-t border-line-2 pt-3">
          {benchmark.series.map((s) => (
            <div key={s.policy} className="flex items-center justify-between gap-2">
              <span className="label flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-0.5 w-4"
                  style={{
                    background: POLICY_META[s.policy]?.colour,
                    opacity: s.policy === "labloop" ? 1 : 0.75,
                  }}
                />
                {POLICY_META[s.policy]?.label ?? s.policy}
              </span>
              <span className="font-mono text-[11px] tnum">
                {fmt(s.final)}% · reached {s.reached}/{s.seeds}
              </span>
            </div>
          ))}
        </div>
        {uplift !== null && (
          <p className="label label-muted mt-3 normal-case tracking-normal">
            +{fmt(uplift)} points over random sampling at {benchmark.nExperiments} experiments.
            Greedy is close behind and the gap is in reliability, not speed — see the benchmark
            page.
          </p>
        )}
      </Card>
    </div>
  );
}
