"use client";

import { useState } from "react";

import { SCALE, fmt, readableOn, scaleColour, scaleStep, titleCase } from "@/lib/format";
import type { Slice } from "@/lib/types";

type Props = {
  slice: Slice;
  values: (number | null)[][];
  /** Pool indices chosen this round, starred on the grid. */
  picked?: number[];
  /** Everything measured so far, ringed. */
  observed?: number[];
  min?: number;
  max?: number;
  unit?: string;
  legendLabel?: string;
};

export function Heatmap({
  slice,
  values,
  picked = [],
  observed = [],
  min = 0,
  max = 100,
  unit = "%",
  legendLabel = "predicted yield",
}: Props) {
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const pickedSet = new Set(picked);
  const observedSet = new Set(observed);

  const active = hover ? values[hover.r]?.[hover.c] ?? null : null;

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-max">
          {/* column headings */}
          <div className="flex">
            <div className="w-28 shrink-0" />
            {slice.cols.map((c) => (
              <div
                key={c}
                className="label label-muted w-7 shrink-0 text-center"
                style={{ writingMode: "vertical-rl" }}
                title={c}
              >
                {c.replace("additive_", "")}
              </div>
            ))}
          </div>

          {slice.rows.map((rowName, r) => (
            <div key={rowName} className="flex items-center">
              <div className="label w-28 shrink-0 truncate pr-2 text-right" title={rowName}>
                {rowName}
              </div>
              {slice.cols.map((colName, c) => {
                const v = values[r]?.[c] ?? null;
                const idx = slice.index[r]?.[c] ?? -1;
                const isPicked = pickedSet.has(idx);
                const isObserved = observedSet.has(idx);
                const step = v === null ? 0 : scaleStep(v, min, max);
                const isHover = hover?.r === r && hover?.c === c;
                return (
                  <button
                    key={colName}
                    type="button"
                    onMouseEnter={() => setHover({ r, c })}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover({ r, c })}
                    onBlur={() => setHover(null)}
                    aria-label={`${rowName}, ${colName}: ${
                      v === null ? "no condition" : `${fmt(v)}${unit}`
                    }${isPicked ? ", selected this round" : ""}${
                      isObserved ? ", already measured" : ""
                    }`}
                    className="relative m-[1px] h-7 w-[26px] shrink-0 cursor-pointer rounded-[3px] transition-transform duration-150"
                    style={{
                      background: scaleColour(v, min, max),
                      border: v === null ? "1px dashed var(--color-line-2)" : "none",
                      outline: isPicked ? "2px solid var(--color-flag)" : undefined,
                      outlineOffset: isPicked ? "-2px" : undefined,
                      transform: isHover ? "scale(1.18)" : undefined,
                      zIndex: isHover ? 5 : undefined,
                      boxShadow: isObserved && !isPicked ? "inset 0 0 0 1.5px #2c3b1e" : undefined,
                    }}
                  >
                    {isPicked && (
                      <span
                        aria-hidden
                        className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold"
                        style={{ color: readableOn(step) }}
                      >
                        ★
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* legend + readout. The spec's caveat: never make colour the only channel. */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line-2 pt-3">
        <div className="flex items-center gap-2">
          <span className="label label-muted">{legendLabel}</span>
          <div className="flex">
            {SCALE.map((hex, i) => (
              <span
                key={hex}
                className="h-3 w-6"
                style={{ background: hex }}
                title={`${Math.round(min + (i / SCALE.length) * (max - min))}–${Math.round(
                  min + ((i + 1) / SCALE.length) * (max - min),
                )}${unit}`}
              />
            ))}
          </div>
          <span className="label label-muted tnum">
            {min}–{max}
            {unit}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span className="label label-muted">
            <span className="text-flag">★</span> this round
          </span>
          <span className="label label-muted">▣ measured</span>
          <span className="label tnum min-w-[9rem] text-right">
            {hover
              ? `${slice.rows[hover.r]} · ${slice.cols[hover.c]} · ${fmt(active)}${unit}`
              : "hover a cell"}
          </span>
        </div>
      </div>

      <p className="label label-muted mt-2">
        Holding {Object.entries(slice.fixed).map(([k, v]) => `${titleCase(k)} = ${v}`).join(", ")}
      </p>
    </div>
  );
}
