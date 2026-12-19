"use client";

import { useMemo, useState } from "react";

import { fmt, titleCase } from "@/lib/format";
import type { Pick as PickType, Round } from "@/lib/types";

/** The bench plan: wells, conditions, predictions, and a field per well for the
 *  number that comes back. Export writes the same rows the Python side reads,
 *  so a round can be run by hand and filed without retyping. */
export function BenchPlan({
  round,
  varNames,
  unit = "%",
  objective = "yield",
}: {
  round: Round;
  varNames: string[];
  unit?: string;
  objective?: string;
}) {
  const [entries, setEntries] = useState<Record<number, string>>({});
  const [filed, setFiled] = useState(false);

  const entered = useMemo(
    () => Object.values(entries).filter((v) => v.trim() !== "" && Number.isFinite(Number(v))).length,
    [entries],
  );

  function set(index: number, value: string) {
    setFiled(false);
    setEntries((e) => ({ ...e, [index]: value }));
  }

  function rowsFor(p: PickType) {
    return varNames.map((v) => p.condition[v] ?? "");
  }

  function exportCsv() {
    const header = [
      "well",
      "round",
      "condition_index",
      ...varNames,
      "predicted",
      "predicted_sd",
      objective,
    ];
    const lines = [header.join(",")];
    for (const p of round.picks) {
      const typed = entries[p.index];
      const measured = typed !== undefined && typed.trim() !== "" ? typed : "";
      lines.push(
        [
          p.well,
          round.number,
          p.index,
          ...rowsFor(p).map((s) => `"${s}"`),
          fmt(p.predicted, 2),
          fmt(p.predictedSd, 2),
          measured,
        ].join(","),
      );
    }
    // Controls belong on the exported plan, not just the screen.
    const blanks = varNames.map(() => '"—"').join(",");
    lines.push(`G12,${round.number},,${blanks},,,negative_control`);
    lines.push(`H12,${round.number},,${blanks},,,positive_control`);

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `labloop_round${round.number}_plan.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-sm">
          <caption className="sr-only">
            Bench plan for round {round.number}: {round.picks.length} conditions with predicted{" "}
            {objective} and a field for the measured result.
          </caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="label py-2 pr-3 text-left">
                Well
              </th>
              {varNames.map((v) => (
                <th key={v} scope="col" className="label py-2 pr-3 text-left">
                  {titleCase(v)}
                </th>
              ))}
              <th scope="col" className="label py-2 pr-3 text-right">
                Predicted
              </th>
              <th scope="col" className="label py-2 text-left">
                Measured {unit}
              </th>
            </tr>
          </thead>
          <tbody>
            {round.picks.map((p) => (
              <tr key={p.index} className="border-b border-line-2 last:border-0">
                <td className="py-1.5 pr-3 font-mono text-xs">{p.well}</td>
                {rowsFor(p).map((val, i) => (
                  <td key={i} className="py-1.5 pr-3 text-xs">
                    {val}
                  </td>
                ))}
                <td className="py-1.5 pr-3 text-right font-mono text-xs tnum">
                  {p.predicted === null ? (
                    <span className="text-muted">seed design</span>
                  ) : (
                    <>
                      {fmt(p.predicted)}
                      <span className="text-muted"> ± {fmt(p.predictedSd)}</span>
                    </>
                  )}
                </td>
                <td className="py-1.5">
                  <label className="sr-only" htmlFor={`m-${p.index}`}>
                    Measured {objective} for well {p.well}
                  </label>
                  <input
                    id={`m-${p.index}`}
                    inputMode="decimal"
                    value={entries[p.index] ?? ""}
                    onChange={(e) => set(p.index, e.target.value)}
                    placeholder="—"
                    className="w-24 rounded-md border border-line bg-paper-2 px-2 py-1 font-mono text-xs tnum focus:border-forest focus:bg-paper"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="label label-muted">
          Controls added automatically · G12 negative · H12 positive · {entered}/
          {round.picks.length} results entered
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="label cursor-pointer rounded-md border border-line bg-paper-2 px-3 py-2 transition-colors duration-200 hover:bg-sage"
          >
            Export plan CSV
          </button>
          <button
            type="button"
            disabled={entered === 0}
            onClick={() => setFiled(true)}
            className="label cursor-pointer rounded-md bg-forest px-3 py-2 text-sage-2 transition-colors duration-200 hover:bg-forest-2 disabled:cursor-not-allowed disabled:opacity-40"
          >
            File {entered} result{entered === 1 ? "" : "s"}
          </button>
        </div>
      </div>

      {filed && (
        <p role="status" className="label mt-3 rounded-md bg-sage-2 px-3 py-2">
          {entered} result{entered === 1 ? "" : "s"} held in this browser. Export the CSV and
          feed it to <code className="font-mono">ManualOracle.enter()</code> to advance the
          campaign — this page does not write to the sealed oracle itself.
        </p>
      )}
    </div>
  );
}
