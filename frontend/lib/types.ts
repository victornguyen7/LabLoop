/** Shapes written by scripts/export_ui_data.py. */

export type Pick = {
  index: number;
  well: string;
  condition: Record<string, string>;
  predicted: number | null;
  predictedSd: number | null;
  measured: number | null;
};

export type Surface = {
  mu: (number | null)[][];
  sd: (number | null)[][];
};

export type Round = {
  number: number;
  reason: string;
  timestamp: string;
  experimentsUsed: number;
  bestSoFar: number;
  picks: Pick[];
  /** null while the campaign is still in seed design: there is no model yet. */
  surface: Surface | null;
};

export type Variable = {
  name: string;
  kind: "continuous" | "categorical";
  levels: string[];
  unit: string;
};

export type Slice = {
  rowVar: string;
  colVar: string;
  fixed: Record<string, string>;
  rows: string[];
  cols: string[];
  index: number[][];
  /** Sealed ground truth, revealed only at the end of a replay. */
  truth: (number | null)[][];
};

export type CampaignData = {
  dataset: string;
  title: string;
  objective: string;
  unit: string;
  optimum: number;
  poolSize: number;
  batchSize: number;
  policy: string;
  variables: Variable[];
  slice: Slice;
  rounds: Round[];
  best: { condition: Record<string, string>; value: number; experiments: number };
};

export type Series = {
  policy: string;
  mean: number[];
  sd: number[];
  final: number;
  finalSd: number;
  reached: number;
  seeds: number;
  /** null means fewer than half the seeds ever reached the target: censored. */
  medianToTarget: number | null;
};

export type BenchmarkData = {
  dataset: string;
  objective: string;
  optimum: number;
  poolSize: number;
  nExperiments: number;
  batchSize: number;
  seeds: number;
  target: number;
  headline: string;
  series: Series[];
};

/** One policy's outcome at one readout noise level. */
export type NoisePolicy = {
  /** Best value the campaign measured: what a scientist reading the screen believes. */
  reported: number;
  /** Noiseless value of that same condition: what they get on re-running it. */
  actual: number;
  actualSd: number;
  overstatement: number;
  /** Seeds whose reported best exceeded what is physically possible. */
  impossible: number;
};

export type NoiseLevel = {
  noiseSd: number;
  policies: Record<string, NoisePolicy>;
  /** labloop actual − random actual. Negative means random did better. */
  advantage: number | null;
};

export type NoiseData = {
  dataset: string;
  objective: string;
  unit: string;
  maxPossible: number;
  seeds: number;
  nExperiments: number;
  policies: string[];
  levels: NoiseLevel[];
};
