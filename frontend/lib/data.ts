import campaignJson from "@/public/data/campaign.json";
import benchmarkJson from "@/public/data/benchmark.json";
import noiseJson from "@/public/data/noise.json";

import type { BenchmarkData, CampaignData, NoiseData } from "./types";

/* Both datasets are produced by `uv run python scripts/export_ui_data.py` and
 * imported statically, so the demo runs with no backend process.
 *
 * To put it on a live Python service later, this is the only file that changes:
 * swap the import for `await fetch(`${API}/campaign`).then(r => r.json())`. The
 * accessors are already async so no caller has to move. */

export async function getCampaign(): Promise<CampaignData> {
  return campaignJson as unknown as CampaignData;
}

export async function getBenchmark(): Promise<BenchmarkData> {
  return benchmarkJson as unknown as BenchmarkData;
}

export async function getNoise(): Promise<NoiseData> {
  return noiseJson as unknown as NoiseData;
}
