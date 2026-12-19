import type { ReactNode } from "react";

/* The text fallback every chart carries. First column left, the rest right:
 * labels read from the left, numbers line up on the right. */

export function DataTable({
  head,
  rows,
  caption,
  summary = "Data table",
}: {
  head: string[];
  rows: ReactNode[][];
  caption?: string;
  summary?: string;
}) {
  return (
    <details className="mt-3 border-t border-line pt-3">
      <summary className="label cursor-pointer">{summary}</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line">
              {head.map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={`label py-2 ${i ? "text-right" : "text-left"} ${
                    i < head.length - 1 ? "pr-4" : ""
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-b border-line-2 last:border-0">
                {row.map((cell, i) => (
                  <td
                    key={i}
                    className={`py-1.5 text-xs ${i ? "text-right font-mono tnum" : ""} ${
                      i < row.length - 1 ? "pr-4" : ""
                    }`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
