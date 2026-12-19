import type { ReactNode } from "react";

type Props = {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "paper" | "forest" | "sage";
  as?: "div" | "section";
};

const TONES = {
  paper: "bg-paper border-line text-ink",
  forest: "bg-forest border-forest text-sage-2",
  sage: "bg-sage-2 border-line text-ink",
} as const;

export function Card({ title, aside, children, className = "", tone = "paper", as = "section" }: Props) {
  const Tag = as;
  return (
    <Tag
      className={`rounded-xl border border-dashed px-4 pb-4 pt-3.5 ${TONES[tone]} ${className}`}
    >
      {(title || aside) && (
        <header className="mb-3 flex items-baseline justify-between gap-3 border-b border-line-2 pb-2.5">
          {title && (
            <h2 className={`label ${tone === "forest" ? "text-sage" : ""}`}>{title}</h2>
          )}
          {aside && <div className="label label-muted shrink-0">{aside}</div>}
        </header>
      )}
      {children}
    </Tag>
  );
}
