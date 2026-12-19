"use client";

import { DataTable } from "@/components/ui/DataTable";
import { fmt } from "@/lib/format";
import type { NoiseData } from "@/lib/types";

/* The reported-vs-actual gap, by readout noise.
 *
 * Reported is the best value the campaign *measured* -- what a scientist reading
 * the screen believes. Actual is the noiseless value of that same condition --
 * what they get on re-running it. Picking the maximum of many noisy draws selects
 * for lucky error as well as genuine quality, so the gap grows with the noise.
 *
 * Drawn as bars rather than a line chart on purpose: the noise levels are 0, 2,
 * 5, 10 and 20, so plotting them on an index axis would put the crossover in the
 * wrong place, and a true linear axis would crowd the low end where the
 * interesting behaviour is. */

export function NoiseGap({ n, policy = "labloop" }: { n: NoiseData; policy?: string }) {
  const rows = n.levels
    .map((l) => ({ sd: l.noiseSd, advantage: l.advantage, ...l.policies[policy] }))
    .filter((r) => r.actual !== undefined);

  if (rows.length === 0) return null;

  const lo = Math.floor(Math.min(...rows.map((r) => r.actual)) / 5) * 5 - 5;
  const hi = Math.ceil(Math.max(...rows.map((r) => r.reported)) / 5) * 5;
  const pct = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
  const possible = pct(n.maxPossible);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5">
        <Key swatch="bg-forest" label="Actual (re-run)" />
        <Key swatch="bg-flag" label="Overstatement" />
        <span className="label label-muted">
          <span className="mr-1.5 inline-block h-3 w-0 border-l border-dashed border-ink align-middle" />
          physically possible maximum
        </span>
      </div>

      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.sd} className="flex items-center gap-3">
            <span className="label label-muted w-14 shrink-0 tabular-nums">
              sd {fmt(r.sd, 0)}
            </span>

            <span className="relative h-6 flex-1 rounded-sm bg-paper-2">
              <span
                className="absolute inset-y-0 left-0 rounded-l-sm bg-forest"
                style={{ width: `${pct(r.actual)}%` }}
              />
              {r.overstatement > 0.05 && (
                <span
                  className="absolute inset-y-0 bg-flag opacity-85"
                  style={{
                    left: `${pct(r.actual)}%`,
                    width: `${Math.max(pct(r.reported) - pct(r.actual), 0)}%`,
                  }}
                />
              )}
              {/* The line a yield cannot cross. Everything to its right is error. */}
              <span
                className="absolute inset-y-[-3px] w-0 border-l border-dashed border-ink"
                style={{ left: `${possible}%` }}
              />
            </span>

            <span className="w-16 shrink-0 text-right font-mono text-[11px] tnum">
              {fmt(r.actual)}%
            </span>
            <span
              className={`w-20 shrink-0 text-right font-mono text-[11px] tnum ${
                r.overstatement > 0.05 ? "text-flag" : "text-muted"
              }`}
            >
              {r.overstatement > 0.05 ? `+${fmt(r.overstatement)} over` : "exact"}
            </span>
            <span
              className={`w-14 shrink-0 text-right font-mono text-[11px] tnum ${
                r.impossible > 0 ? "text-flag" : "text-muted"
              }`}
            >
              {r.impossible}/{n.seeds}
            </span>
          </li>
        ))}
      </ul>

      <p className="label label-muted mt-3 normal-case tracking-normal">
        Right-hand column: campaigns reporting a yield above {fmt(n.maxPossible, 0)}%, which is
        physically impossible. At a realistic plate noise of sd 2, most of them do.
      </p>

      <DataTable
        caption={`Reported and actual best yield by readout noise, ${n.seeds} seeds each`}
        head={["Noise sd", "Reported", "Actual", "Overstated", "Impossible", "vs random"]}
        rows={rows.map((r) => [
          fmt(r.sd, 0),
          `${fmt(r.reported)}%`,
          `${fmt(r.actual)}%`,
          `+${fmt(r.overstatement)}`,
          `${r.impossible}/${n.seeds}`,
          r.advantage === null ? "—" : `${r.advantage > 0 ? "+" : ""}${fmt(r.advantage)}`,
        ])}
      />
    </div>
  );
}

function Key({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="label label-muted flex items-center gap-1.5">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm ${swatch}`} />
      {label}
    </span>
  );
}
