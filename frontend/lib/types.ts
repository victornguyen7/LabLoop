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
};

export type Slice = {
  rowVar: string;
  colVar: string;
  fixed: Record<string, string>;
  rows: string[];
  cols: string[];
  index: number[][];
  /** Sealed ground truth. Only a dataset replay has one; a scientist's own run does not. */
  truth?: (number | null)[][];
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

/* ---- Live runs: the shapes src/labloop/webdata.py writes ---- */

export type VariableSpec = {
  name: string;
  kind: "continuous" | "categorical";
  low?: number;
  high?: number;
  steps?: number;
  levels?: string[];
};

export type RunSpec = {
  title: string;
  description?: string;
  objective: {
    name: string;
    unit?: string;
    direction: "maximise" | "minimise";
    target?: number | null;
  };
  batch_size: number;
  variables: VariableSpec[];
};

export type LiveRound = {
  number: number;
  reason: string;
  timestamp: string;
  /** false means this batch is the one waiting to be run. */
  entered: boolean;
  picks: Pick[];
  surface: Surface | null;
};

export type LiveRun = {
  id: string;
  created: string;
  updated: string;
  title: string;
  description: string;
  objective: string;
  unit: string;
  direction: string;
  target: number | null;
  poolSize: number;
  batchSize: number;
  policy: string;
  /** Experiments needed before anything is fitted: two per variable. */
  nSeed: number;
  variables: Variable[];
  slice: Slice;
  rounds: LiveRound[];
  /** Best measured after each experiment, in the scientist's own units. */
  curve: number[];
  scale: { min: number; max: number };
  experimentsUsed: number;
  roundsEntered: number;
  best: { condition: Record<string, string>; value: number; experiments: number } | null;
  /** Pooled sd of conditions you entered more than once. Null if none were. */
  spread: { sd: number; conditions: number; measurements: number } | null;
  /** What the last entered round added to the best so far. */
  lastGain: number | null;
  goalReached: boolean;
  report: string;
};

export type RunSummary = {
  id: string;
  created: string;
  updated: string;
  title: string;
  description: string;
  objective: string;
  unit: string;
  direction: string;
  target: number | null;
  variables: string[];
  roundsEntered: number;
  experimentsUsed: number;
  best: number | null;
  /** A batch is proposed and waiting for results. */
  pending: boolean;
};
