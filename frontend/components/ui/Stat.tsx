import type { ReactNode } from "react";

export function Stat({
  value,
  unit,
  caption,
  size = "lg",
  onDark = false,
}: {
  value: ReactNode;
  unit?: string;
  caption?: ReactNode;
  size?: "lg" | "md" | "sm";
  /** Muted grey on forest green is about 2.3:1. Switch the caption to sage. */
  onDark?: boolean;
}) {
  const sizes = { lg: "text-6xl", md: "text-4xl", sm: "text-2xl" } as const;
  return (
    <div>
      <div className={`figure ${sizes[size]}`}>
        {value}
        {unit && <span className={`ml-1 text-[0.4em] font-normal ${onDark ? "text-sage" : "text-muted"}`}>{unit}</span>}
      </div>
      {caption && (
        <div className={`label mt-2 ${onDark ? "text-sage" : "label-muted"}`}>{caption}</div>
      )}
    </div>
  );
}
