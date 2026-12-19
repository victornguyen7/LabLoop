import type { LiveRun, RunSpec, RunSummary } from "./types";

/* LabLoop's Python, running in this tab.
 *
 * The published site has no backend. Rather than reimplement the Gaussian process
 * in TypeScript -- a second model to keep in step with the first, and the surest
 * way to publish numbers the benchmark never measured -- the project's own package
 * runs under Pyodide in a worker. The only thing replaced is storage: runs live in
 * localStorage instead of in files.
 *
 * The cost is honest and up front: the first visit downloads a Python runtime with
 * numpy, scipy, scikit-learn and pandas. After that the browser caches it. */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const STORAGE_KEY = "labloop.runs.v1";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type Progress = { stage: string; detail: string };

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason: ApiError) => void;
};

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
const listeners = new Set<(p: Progress) => void>();
let latest: Progress = { stage: "idle", detail: "" };

export function onProgress(fn: (p: Progress) => void): () => void {
  listeners.add(fn);
  if (latest.stage !== "idle") fn(latest);
  return () => listeners.delete(fn);
}

function readStore(): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, string>) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // A run carries the model's prediction for every condition in the pool, so a
    // large space fills the 5 MB quota in a handful of runs. Say so rather than
    // dropping the newest round silently.
    latest = {
      stage: "full",
      detail: "Browser storage is full — delete a run from History to save more.",
    };
    listeners.forEach((fn) => fn(latest));
  }
}

function start(): Worker {
  if (worker) return worker;
  worker = new Worker(`${BASE}/py/labloop-worker.mjs`, { type: "module" });
  worker.onmessage = (event: MessageEvent) => {
    const msg = event.data;
    if (msg.type === "progress") {
      latest = { stage: msg.stage, detail: msg.detail };
      listeners.forEach((fn) => fn(latest));
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.ok) {
      if (msg.store) writeStore(msg.store);
      p.resolve(msg.data);
    } else {
      p.reject(new ApiError(msg.error ?? "Something went wrong", msg.status ?? 500));
    }
  };
  worker.onerror = (e) => {
    const err = new ApiError(
      `The model failed to start: ${e.message ?? "unknown error"}`,
      500,
    );
    pending.forEach((p) => p.reject(err));
    pending.clear();
  };
  return worker;
}

function call<T>(op: string, payload?: unknown): Promise<T> {
  const w = start();
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, op, payload, saved: readStore() });
  });
}

export const api = {
  /** Warm the runtime so the first real call is not the one that waits. */
  boot: () => call<null>("boot"),
  health: async () => ({ ok: true, runs: Object.keys(readStore()).length }),
  template: () => call<{ spec: RunSpec }>("template"),
  listRuns: () => call<RunSummary[]>("list"),
  getRun: (id: string) => call<LiveRun>("get", { id }),
  createRun: (spec: RunSpec, resultsCsv?: string) =>
    call<LiveRun>("create", { spec, resultsCsv }),
  enterResults: (id: string, roundNumber: number, results: number[]) =>
    call<LiveRun>("enterResults", { id, number: roundNumber, results }),
  undo: (id: string) => call<LiveRun>("undo", { id }),
  remove: (id: string) => call<{ ok: boolean }>("remove", { id }),
};
