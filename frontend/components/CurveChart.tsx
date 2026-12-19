"use client";

import { useMemo, useRef, useState } from "react";

import { fmt } from "@/lib/format";

export type CurveSeries = {
  key: string;
  label: string;
  colour: string;
  /** Dash pattern, so series stay distinguishable without colour. */
  dash: string;
  mean: number[];
  /** Optional ± band (standard deviation across seeds). */
  sd?: number[];
};

type RefLine = { value: number; label: string; style: "dash" | "dot" };

type Props = {
  series: CurveSeries[];
  xLabel?: string;
  yLabel?: string;
  unit?: string;
  refLines?: RefLine[];
  yMin?: number;
  yMax?: number;
  height?: number;
  showBands?: boolean;
};

const W = 900;
const PAD = { top: 14, right: 104, bottom: 38, left: 46 };

export function CurveChart({
  series,
  xLabel = "experiments run",
  yLabel = "best yield so far",
  unit = "%",
  refLines = [],
  yMin,
  yMax,
  height = 320,
  showBands = true,
}: Props) {
  const [hoverX, setHoverX] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const H = height;

  const n = Math.max(...series.map((s) => s.mean.length), 1);

  const [lo, hi] = useMemo(() => {
    // Scale to the means and the reference lines. Including the band edges let a
    // single wide round-1 standard deviation drag the axis to zero, which flattened
    // every difference in the 85-100% region the chart exists to show. Bands are
    // clipped to the plot area instead of widening it.
    const all: number[] = [];
    for (const s of series) all.push(...s.mean);
    for (const r of refLines) all.push(r.value);
    const min = Math.min(...all);
    const max = Math.max(...all);
    const pad = (max - min) * 0.08 || 1;
    return [yMin ?? min - pad, yMax ?? max + pad];
  }, [series, refLines, yMin, yMax]);

  const x = (i: number) => PAD.left + (i / Math.max(n - 1, 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) =>
    PAD.top + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);

  const ticks = useMemo(() => {
    const out: number[] = [];
    const step = (hi - lo) / 4;
    for (let k = 0; k <= 4; k++) out.push(lo + k * step);
    return out;
  }, [lo, hi]);

  const xTicks = useMemo(() => {
    const every = n <= 12 ? 2 : Math.ceil(n / 8);
    const out: number[] = [];
    for (let i = 0; i < n; i += every) out.push(i);
    if (out[out.length - 1] !== n - 1) out.push(n - 1);
    return out;
  }, [n]);

  /** Direct labels beat a detached legend, but three converging curves put their
   *  labels on the same pixel. Nudge them apart, keeping their order. */
  const labelYs = useMemo(() => {
    const MIN_GAP = 13;
    const wanted = series.map((s, i) => ({
      i,
      y: y(s.mean[s.mean.length - 1]),
    }));
    wanted.sort((a, b) => a.y - b.y);
    for (let k = 1; k < wanted.length; k++) {
      if (wanted[k].y - wanted[k - 1].y < MIN_GAP) {
        wanted[k].y = wanted[k - 1].y + MIN_GAP;
      }
    }
    const out: number[] = new Array(series.length).fill(0);
    for (const w of wanted) out[w.i] = w.y;
    return out;
  }, [series, lo, hi, H]);

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(
      ((px - PAD.left) / (W - PAD.left - PAD.right)) * Math.max(n - 1, 1),
    );
    setHoverX(i >= 0 && i < n ? i : null);
  }

  return (
    <div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        style={{ height }}
        role="img"
        aria-label={`${yLabel} against ${xLabel} for ${series
          .map((s) => s.label)
          .join(", ")}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHoverX(null)}
      >
        {/* y grid */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-line-2)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(t) + 3.5}
              textAnchor="end"
              className="fill-muted font-mono"
              fontSize={10}
            >
              {t.toFixed(0)}
            </text>
          </g>
        ))}

        {/* x ticks */}
        {xTicks.map((i) => (
          <text
            key={i}
            x={x(i)}
            y={H - PAD.bottom + 15}
            textAnchor="middle"
            className="fill-muted font-mono"
            fontSize={10}
          >
            {i + 1}
          </text>
        ))}

        {/* reference lines */}
        {refLines.map((r) => (
          <g key={r.label}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(r.value)}
              y2={y(r.value)}
              stroke="var(--color-ink-2)"
              strokeWidth={1}
              strokeDasharray={r.style === "dash" ? "6 4" : "2 3"}
            />
            <text
              x={PAD.left + 4}
              y={y(r.value) - 4}
              className="fill-ink-2 font-mono"
              fontSize={9.5}
            >
              {r.label}
            </text>
          </g>
        ))}

        <defs>
          <clipPath id="plot-area">
            <rect
              x={PAD.left}
              y={PAD.top}
              width={W - PAD.left - PAD.right}
              height={H - PAD.top - PAD.bottom}
            />
          </clipPath>
        </defs>

        {/* uncertainty bands first, so lines sit on top */}
        {showBands &&
          series.map((s) =>
            s.sd ? (
              <path
                key={`${s.key}-band`}
                d={[
                  ...s.mean.map((m, i) => `${i ? "L" : "M"}${x(i)},${y(m + (s.sd?.[i] ?? 0))}`),
                  ...s.mean
                    .map((m, i) => ({ m, i }))
                    .reverse()
                    .map(({ m, i }) => `L${x(i)},${y(m - (s.sd?.[i] ?? 0))}`),
                  "Z",
                ].join(" ")}
                fill={s.colour}
                opacity={0.13}
                clipPath="url(#plot-area)"
              />
            ) : null,
          )}

        {series.map((s) => (
          <path
            key={s.key}
            d={s.mean.map((m, i) => `${i ? "L" : "M"}${x(i)},${y(m)}`).join(" ")}
            fill="none"
            stroke={s.colour}
            strokeWidth={s.key === "labloop" ? 2.4 : 1.6}
            strokeDasharray={s.dash === "none" ? undefined : s.dash}
            strokeLinejoin="round"
            clipPath="url(#plot-area)"
          />
        ))}

        {/* direct labels beat a detached legend */}
        {series.map((s, si) => (
          <text
            key={`${s.key}-label`}
            x={W - PAD.right + 8}
            y={labelYs[si] + 3.5}
            className="font-mono"
            fontSize={10.5}
            fill={s.colour}
          >
            {s.label}
          </text>
        ))}

        {hoverX !== null && (
          <g>
            <line
              x1={x(hoverX)}
              x2={x(hoverX)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              stroke="var(--color-ink-2)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            {series.map((s) =>
              s.mean[hoverX] === undefined ? null : (
                <circle
                  key={`${s.key}-dot`}
                  cx={x(hoverX)}
                  cy={y(s.mean[hoverX])}
                  r={3.2}
                  fill={s.colour}
                />
              ),
            )}
          </g>
        )}

        <text
          x={(W - PAD.right + PAD.left) / 2}
          y={H - 4}
          textAnchor="middle"
          className="fill-muted font-mono"
          fontSize={10}
        >
          {xLabel}
        </text>
      </svg>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <span className="label label-muted">{yLabel}</span>
        <span className="label tnum">
          {hoverX === null
            ? "hover the chart for values"
            : `after ${hoverX + 1} experiments · ` +
              series.map((s) => `${s.label} ${fmt(s.mean[hoverX])}${unit}`).join("  ·  ")}
        </span>
      </div>
    </div>
  );
}
