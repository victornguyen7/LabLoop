/** Seven-step sequential scale, matching --color-s0..s6. */
export const SCALE = [
  "#f2f5e8",
  "#e1e9c8",
  "#c8d8a3",
  "#a8c07b",
  "#86a456",
  "#62823a",
  "#405625",
] as const;

export const POLICY_META: Record<
  string,
  { label: string; colour: string; dash: string; note: string }
> = {
  // Series are separated by dash pattern as well as hue: colour alone fails for
  // ~4% of men and every greyscale print of the slide deck.
  labloop: { label: "LabLoop", colour: "#2c3b1e", dash: "none", note: "EI + diversity filter" },
  greedy: { label: "Greedy", colour: "#b4541f", dash: "7 3", note: "highest predicted mean" },
  random: { label: "Random", colour: "#8d9183", dash: "2 3", note: "uniform from unseen pool" },
};

/** Bucket a value onto the scale. Returns the index, so callers can also use it
 *  to pick a readable text colour. */
export function scaleStep(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return 0;
  const t = (value - min) / (max - min || 1);
  return Math.max(0, Math.min(SCALE.length - 1, Math.floor(t * SCALE.length)));
}

export function scaleColour(value: number | null, min = 0, max = 100): string {
  if (value === null || !Number.isFinite(value)) return "transparent";
  return SCALE[scaleStep(value, min, max)];
}

/** Dark cells need light type. */
export function readableOn(step: number): string {
  return step >= 4 ? "#f4f6ec" : "#2a3320";
}

export function fmt(v: number | null | undefined, places = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return v.toFixed(places);
}

export function titleCase(s: string): string {
  return s.replace(/_/g, " ");
}
