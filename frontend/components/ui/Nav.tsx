"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/setup", label: "New run" },
  { href: "/bench", label: "Bench" },
  { href: "/history", label: "History" },
  { href: "/compare", label: "Benchmark" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Primary" className="flex flex-wrap items-center gap-1.5">
      {LINKS.map((l) => {
        const active = path === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`label cursor-pointer rounded-md px-3 py-2 transition-colors duration-200 ${
              active
                ? "bg-forest text-sage-2"
                : "bg-paper-2 text-ink-2 hover:bg-sage hover:text-forest"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
