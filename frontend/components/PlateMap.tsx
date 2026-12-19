"use client";

import { fmt, readableOn, scaleColour, scaleStep } from "@/lib/format";

const ROWS = "ABCDEFGH".split("");
const COLS = Array.from({ length: 12 }, (_, i) => i + 1);

export type Well = {
  well: string;
  measured: number | null;
  predicted: number | null;
  label: string;
  round: number;
  current: boolean;
};

/** A 96-well plate. One column per round: current round outlined, past rounds
 *  shaded by result. The two controls a real plate always carries are plate-level,
 *  in the last column, so a full column of picks never displaces them. */
export function PlateMap({
  wells,
  controlColumn = 12,
  unit = "%",
  min = 0,
  max = 100,
}: {
  wells: Well[];
  controlColumn?: number;
  unit?: string;
  /** The objective's own range. A yield is 0-100; an impurity may be 0-5, and
   *  shading that against 0-100 renders every well the same pale colour. */
  min?: number;
  max?: number;
}) {
  const byWell = new Map(wells.map((w) => [w.well, w]));
  const neg = `G${controlColumn}`;
  const pos = `H${controlColumn}`;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-max">
        <div className="flex">
          <div className="w-5 shrink-0" />
          {COLS.map((c) => (
            <div key={c} className="label label-muted w-8 shrink-0 text-center">
              {c}
            </div>
          ))}
        </div>

        {ROWS.map((r) => (
          <div key={r} className="flex items-center">
            <div className="label label-muted w-5 shrink-0">{r}</div>
            {COLS.map((c) => {
              const id = `${r}${c}`;
              const w = byWell.get(id);
              const isNeg = id === neg;
              const isPos = id === pos;
              const value = w?.measured ?? null;
              const step = value === null ? 0 : scaleStep(value, min, max);

              let bg = "transparent";
              if (w && value !== null) bg = scaleColour(value, min, max);
              else if (isNeg) bg = "var(--color-paper-2)";
              else if (isPos) bg = "var(--color-sage)";

              const title = w
                ? `${id} · round ${w.round} · ${w.label} · ${
                    value === null ? "pending" : `${fmt(value)}${unit}`
                  }`
                : isNeg
                  ? `${id} · negative control`
                  : isPos
                    ? `${id} · positive control`
                    : `${id} · empty`;

              return (
                <div
                  key={id}
                  title={title}
                  aria-label={title}
                  className="m-[1.5px] flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[9px]"
                  style={{
                    background: bg,
                    border: w?.current
                      ? "2px solid var(--color-flag)"
                      : w
                        ? "1px solid var(--color-forest)"
                        : "1px dashed var(--color-line-2)",
                    color: readableOn(step),
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  {isNeg
                    ? "–"
                    : isPos
                      ? "+"
                      : value !== null
                        ? Math.abs(value) >= 10
                          ? Math.round(value)
                          : value.toFixed(1)
                        : ""}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-line-2 pt-3">
        <span className="label label-muted">
          <span className="text-flag">◯</span> this round
        </span>
        <span className="label label-muted">
          ◯ measured (shaded {fmt(min, 0)}–{fmt(max, 0)}
          {unit})
        </span>
        <span className="label label-muted">– negative control · + positive control</span>
      </div>
    </div>
  );
}
