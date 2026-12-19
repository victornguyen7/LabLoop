"use client";

import { useEffect, useState } from "react";

import { api, onProgress, type Progress } from "@/lib/api";

/* The first visit downloads a Python runtime and four scientific packages before
 * anything can be fitted. That is tens of megabytes, so it gets a real progress
 * line rather than a spinner: a blank page for forty seconds reads as broken. */

const STAGES: Record<string, string> = {
  runtime: "1 of 4",
  packages: "2 of 4",
  labloop: "3 of 4",
  start: "4 of 4",
};

export function ModelStatus() {
  const [p, setP] = useState<Progress | null>(null);

  useEffect(() => {
    const off = onProgress(setP);
    api.boot().catch(() => {});
    return off;
  }, []);

  if (!p || p.stage === "ready" || p.stage === "idle") return null;

  const full = p.stage === "full";
  return (
    <div
      role="status"
      className={`mb-4 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-2.5 ${
        full
          ? "border-clay/40 bg-clay/10"
          : "border-line-2 bg-paper-2"
      }`}
    >
      {!full && (
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-forest" />
      )}
      <span className="label text-ink">{p.detail}</span>
      {STAGES[p.stage] && (
        <span className="label label-muted ml-auto">{STAGES[p.stage]}</span>
      )}
      {!full && (
        <span className="label label-muted w-full normal-case tracking-normal">
          LabLoop runs its model in this tab, so nothing you type is uploaded. The
          download is cached after the first visit.
        </span>
      )}
    </div>
  );
}
