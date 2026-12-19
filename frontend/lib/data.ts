import benchmarkJson from "@/public/data/benchmark.json";
import noiseJson from "@/public/data/noise.json";

import type { BenchmarkData, NoiseData } from "./types";

/* The benchmark and the noise study, produced by `uv run labloop-benchmark` via
 * `scripts/export_ui_data.py`. These are static on purpose: a 20-seed sweep over a
 * sealed published dataset is a finished result, not live state.
 *
 * A scientist's own runs are the opposite and go through `lib/api.ts` to the model
 * running in the browser, because they change every time a plate comes back. */

export async function getBenchmark(): Promise<BenchmarkData> {
  return benchmarkJson as unknown as BenchmarkData;
}

export async function getNoise(): Promise<NoiseData> {
  return noiseJson as unknown as NoiseData;
}
