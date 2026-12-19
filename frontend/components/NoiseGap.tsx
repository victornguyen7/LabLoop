"use client";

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

      <details className="mt-3 border-t border-line pt-3">
        <summary className="label cursor-pointer">Data table</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-sm">
            <caption className="sr-only">
              Reported and actual best yield by readout noise, {n.seeds} seeds each
            </caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="label py-2 pr-4 text-left">
                  Noise sd
                </th>
                <th scope="col" className="label py-2 pr-4 text-right">
                  Reported
                </th>
                <th scope="col" className="label py-2 pr-4 text-right">
                  Actual
                </th>
                <th scope="col" className="label py-2 pr-4 text-right">
                  Overstated
                </th>
                <th scope="col" className="label py-2 pr-4 text-right">
                  Impossible
                </th>
                <th scope="col" className="label py-2 text-right">
                  vs random
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sd} className="border-b border-line-2 last:border-0">
                  <td className="py-1.5 pr-4 font-mono text-xs tnum">{fmt(r.sd, 0)}</td>
                  <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                    {fmt(r.reported)}%
                  </td>
                  <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                    {fmt(r.actual)}%
                  </td>
                  <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                    +{fmt(r.overstatement)}
                  </td>
                  <td className="py-1.5 pr-4 text-right font-mono text-xs tnum">
                    {r.impossible}/{n.seeds}
                  </td>
                  <td className="py-1.5 text-right font-mono text-xs tnum">
                    {r.advantage === null
                      ? "—"
                      : `${r.advantage > 0 ? "+" : ""}${fmt(r.advantage)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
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

/** The advantage over random as the readout gets noisier -- it decays and inverts. */
export function NoiseAdvantage({ n }: { n: NoiseData }) {
  const rows = n.levels.filter((l) => l.advantage !== null);
  const span = Math.max(...rows.map((l) => Math.abs(l.advantage as number)), 1);

  return (
    <div>
      <ul className="space-y-2">
        {rows.map((l) => {
          const v = l.advantage as number;
          const w = (Math.abs(v) / span) * 50;
          return (
            <li key={l.noiseSd} className="flex items-center gap-3">
              <span className="label label-muted w-14 shrink-0 tabular-nums">
                sd {fmt(l.noiseSd, 0)}
              </span>
              <span className="relative h-5 flex-1 rounded-sm bg-paper-2">
                <span className="absolute inset-y-[-2px] left-1/2 w-0 border-l border-line" />
                <span
                  className={`absolute inset-y-0 ${v >= 0 ? "bg-forest" : "bg-flag"}`}
                  style={
                    v >= 0
                      ? { left: "50%", width: `${w}%` }
                      : { right: "50%", width: `${w}%` }
                  }
                />
              </span>
              <span
                className={`w-14 shrink-0 text-right font-mono text-[11px] tnum ${
                  v < 0 ? "text-flag" : ""
                }`}
              >
                {v > 0 ? "+" : ""}
                {fmt(v)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="label label-muted mt-3 border-t border-line-2 pt-2.5 normal-case tracking-normal">
        Percentage points above random, scored on ground truth. The loop is hurt more by noise
        than random is, because sampling where values are high harvests more lucky draws. Past
        roughly sd 18 the advantage inverts.
      </p>
    </div>
  );
}
