import type { LiveRun, RunSpec, RunSummary } from "./types";

/* The Python API, reached through the /api rewrite in next.config.ts.
 *
 * Every call surfaces the server's own error text. A run definition is rejected by
 * the field that is wrong ("variable 'temp' has values outside its declared range"),
 * and swallowing that for a generic "something went wrong" would leave a scientist
 * guessing which of twelve inputs to change. */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Cannot reach the LabLoop API. Start it with `uv run labloop-server`.",
      0,
    );
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError(`Server sent ${res.status}: ${text.slice(0, 200)}`, res.status);
    }
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error;
    throw new ApiError(msg ?? `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  health: () => call<{ ok: boolean; runs: number }>("/health"),
  template: () => call<{ spec: RunSpec }>("/template"),
  listRuns: () => call<RunSummary[]>("/runs"),
  getRun: (id: string) => call<LiveRun>(`/runs/${encodeURIComponent(id)}`),
  createRun: (spec: RunSpec, resultsCsv?: string) =>
    call<LiveRun>("/runs", {
      method: "POST",
      body: JSON.stringify({ spec, resultsCsv }),
    }),
  enterResults: (id: string, roundNumber: number, results: number[]) =>
    call<LiveRun>(`/runs/${encodeURIComponent(id)}/results`, {
      method: "POST",
      body: JSON.stringify({ number: roundNumber, results }),
    }),
  undo: (id: string) =>
    call<LiveRun>(`/runs/${encodeURIComponent(id)}/undo`, { method: "POST" }),
  remove: (id: string) =>
    call<{ ok: boolean }>(`/runs/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
