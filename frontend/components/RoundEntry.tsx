"use client";

import { useEffect, useMemo, useState } from "react";

import { Card } from "@/components/ui/Card";
import { ApiError } from "@/lib/api";
import { fmt } from "@/lib/format";
import type { LiveRound } from "@/lib/types";

/* One round, as a plate plan with a field per well.
 *
 * Read-only when `onFile` is absent, which is how a finished round is revisited.
 * The CSV export writes the same columns the Python side reads back, so a round can
 * be carried to the bench, run, and filed without retyping anything. */

export function RoundEntry({
  round,
  varNames,
  objective,
  unit = "",
  seedRound = false,
  nSeed,
  onFile,
}: {
  round: LiveRound;
  varNames: string[];
  objective: string;
  unit?: string;
  seedRound?: boolean;
  nSeed?: number;
  onFile?: (results: number[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A new round clears the fields rather than inheriting the last one's numbers.
  useEffect(() => {
    setDraft(round.picks.map((p) => (p.measured === null ? "" : String(p.measured))));
    setError(null);
  }, [round.number, round.picks]);

  const values = useMemo(
    () => draft.map((d) => (d.trim() === "" ? null : Number(d))),
    [draft],
  );
  const bad = values.some((v, i) => draft[i].trim() !== "" && !Number.isFinite(v));
  const filled = values.filter((v) => v !== null).length;
  const complete = filled === round.picks.length && !bad;

  async function submit() {
    if (!onFile || !complete) return;
    setBusy(true);
    setError(null);
    try {
      await onFile(values as number[]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const head = ["well", ...varNames, "predicted", "predicted_sd", objective];
    const rows = round.picks.map((p) => [
      p.well,
      ...varNames.map((v) => p.condition[v] ?? ""),
      p.predicted ?? "",
      p.predictedSd ?? "",
      "",
    ]);
    const csv = [head, ...rows].map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `round-${round.number}-plan.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const editable = Boolean(onFile);

  return (
    <Card
      title={`Round ${round.number} — run these ${round.picks.length} conditions`}
      tone={editable ? "sage" : "paper"}
      aside={
        <span className="flex items-center gap-2">
          <span>{round.reason}</span>
          <button
            type="button"
            onClick={exportCsv}
            className="label cursor-pointer rounded bg-paper-2 px-2 py-1 hover:bg-sage"
          >
            ↓ CSV
          </button>
        </span>
      }
    >
      {seedRound && (
        <p className="mb-3 text-sm text-ink-2">
          No model yet — this batch is a space-filling design spread across the whole space.
          Nothing is fitted until there are {nSeed} experiments (two per variable); without
          that the first batch would be guesswork dressed up as a prediction.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="label py-2 pr-4 text-left">
                Well
              </th>
              {varNames.map((v) => (
                <th key={v} scope="col" className="label py-2 pr-4 text-left">
                  {v}
                </th>
              ))}
              <th scope="col" className="label py-2 pr-4 text-right">
                Predicted
              </th>
              <th scope="col" className="label py-2 text-right">
                {objective} {unit && `(${unit})`}
              </th>
            </tr>
          </thead>
          <tbody>
            {round.picks.map((p, i) => (
              <tr key={p.index} className="border-b border-line-2 last:border-0">
                <td className="py-1.5 pr-4 font-mono text-xs">{p.well}</td>
                {varNames.map((v) => (
                  <td key={v} className="py-1.5 pr-4 font-mono text-xs">
                    {p.condition[v]}
                  </td>
                ))}
                <td className="py-1.5 pr-4 text-right font-mono text-xs tnum text-muted">
                  {p.predicted === null
                    ? "—"
                    : `${fmt(p.predicted, 2)} ± ${fmt(p.predictedSd, 2)}`}
                </td>
                <td className="py-1 text-right">
                  {editable ? (
                    <input
                      className="field field-num w-24"
                      inputMode="decimal"
                      value={draft[i] ?? ""}
                      onChange={(e) =>
                        setDraft((d) => d.map((x, k) => (k === i ? e.target.value : x)))
                      }
                      aria-label={`Measured ${objective} for well ${p.well}`}
                      aria-invalid={draft[i]?.trim() !== "" && !Number.isFinite(values[i])}
                      placeholder="—"
                    />
                  ) : (
                    <span className="font-mono text-xs tnum">
                      {p.measured === null ? "—" : fmt(p.measured, 2)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="label label-muted mt-3 normal-case tracking-normal">
        Controls: G12 = negative (blank) · H12 = positive (reference). A real plate always
        carries them, so they are added for you and kept out of the sample column.
      </p>

      {editable && (
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line-2 pt-3">
          <button
            type="button"
            disabled={!complete || busy}
            onClick={submit}
            className="label cursor-pointer rounded-md bg-forest px-4 py-2.5 text-sage-2 transition-colors duration-200 hover:bg-forest-2 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-muted"
          >
            {busy ? "Refitting…" : "File results → design next batch"}
          </button>
          <span className="label label-muted">
            {filled} of {round.picks.length} entered
            {bad && " · some are not numbers"}
          </span>
          {error && <span className="label text-flag normal-case">{error}</span>}
        </div>
      )}
    </Card>
  );
}
