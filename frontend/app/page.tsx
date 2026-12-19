import Link from "next/link";

import { CurveChart } from "@/components/CurveChart";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { getBenchmark, getCampaign } from "@/lib/data";
import { POLICY_META, fmt, titleCase } from "@/lib/format";

export default async function OverviewPage() {
  const c = await getCampaign();
  const b = await getBenchmark();

  const last = c.rounds[c.rounds.length - 1];
  const used = c.best.experiments;
  const saving = 100 * (1 - used / c.poolSize);
  const best = c.rounds.map((r) => r.bestSoFar);

  const labloop = b.series.find((s) => s.policy === "labloop");
  const random = b.series.find((s) => s.policy === "random");
  const uplift =
    labloop && random ? labloop.final - random.final : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Campaign overview</h1>
          <p className="mt-2 text-sm text-ink-2">
            {c.title} · replayed one experiment at a time.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="label rounded-md bg-sage px-3 py-2">
            {c.rounds.length} rounds complete
          </span>
          <span className="label rounded-md bg-forest px-3 py-2 text-sage-2">
            {used} of {c.poolSize.toLocaleString()} conditions used
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        <Card tone="forest" title="Quick access" className="flex flex-col justify-between">
          <ul className="mt-6 space-y-2.5">
            {[
              { href: "/setup", label: "Define a new run" },
              { href: "/bench", label: "Open the bench" },
              { href: "/replay", label: "Replay the campaign" },
              { href: "/compare", label: "Compare policies" },
            ].map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="label cursor-pointer text-sage-2 transition-opacity duration-200 hover:opacity-70"
                >
                  [↗] {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="label mt-8 text-sage opacity-70">
            Outcomes stay sealed behind the oracle.
          </p>
        </Card>

        <Card title="Best yield found" aside={`round ${last.number}`}>
          <Stat value={fmt(c.best.value)} unit="%" caption={`optimum ${fmt(c.optimum, 0)}%`} />
          <dl className="mt-5 space-y-1.5 border-t border-line-2 pt-3">
            {Object.entries(c.best.condition).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="label label-muted">{titleCase(k)}</dt>
                <dd className="font-mono text-[11px]">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title="Experiments spent" aside="budget">
          <Stat value={used} caption={`${saving.toFixed(1)}% fewer than a full screen`} />
          <div className="mt-5 border-t border-line-2 pt-3">
            <div className="label label-muted mb-1.5">
              {used} of {c.poolSize.toLocaleString()}
            </div>
            <div className="h-2 w-full rounded-full bg-paper-2">
              <div
                className="h-2 rounded-full bg-forest"
                style={{ width: `${Math.max(used / c.poolSize, 0.012) * 100}%` }}
              />
            </div>
          </div>
        </Card>

        <Card title="Uplift over random" aside={`${b.seeds} seeds`}>
          <Stat
            value={uplift === null ? "—" : `+${fmt(uplift)}`}
            unit="pts"
            caption="mean best yield, 80 experiments"
          />
          <div className="mt-5 space-y-1.5 border-t border-line-2 pt-3">
            {b.series.map((s) => (
              <div key={s.policy} className="flex items-center justify-between gap-2">
                <span className="label flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="inline-block h-0.5 w-4"
                    style={{
                      background: POLICY_META[s.policy]?.colour,
                      opacity: s.policy === "labloop" ? 1 : 0.75,
                    }}
                  />
                  {POLICY_META[s.policy]?.label ?? s.policy}
                </span>
                <span className="font-mono text-[11px] tnum">
                  {fmt(s.final)}% · {s.reached}/{s.seeds}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Best so far, by round"
          aside="this campaign"
          className="lg:col-span-2"
        >
          <CurveChart
            height={260}
            showBands={false}
            xLabel="round"
            yLabel={`best ${c.objective} so far (%)`}
            series={[
              {
                key: "campaign",
                label: "LabLoop",
                colour: POLICY_META.labloop.colour,
                dash: "none",
                mean: best,
              },
            ]}
            refLines={[{ value: c.optimum, label: `optimum ${fmt(c.optimum, 0)}%`, style: "dash" }]}
          />
        </Card>

        <Card title="Latest round" aside={`round ${last.number}`}>
          <ul className="divide-y divide-line-2">
            {last.picks.slice(0, 8).map((p) => (
              <li key={p.index} className="flex items-center justify-between gap-2 py-1.5">
                <span className="font-mono text-[11px] text-muted">{p.well}</span>
                <span className="flex-1 truncate text-xs" title={Object.values(p.condition).join(" · ")}>
                  {p.condition[c.slice.rowVar]} · {p.condition[c.slice.colVar]}
                </span>
                <span className="font-mono text-[11px] tnum">{fmt(p.measured)}%</span>
              </li>
            ))}
          </ul>
          <Link
            href="/bench"
            className="label mt-3 inline-block cursor-pointer border-b border-line pb-0.5 transition-colors duration-200 hover:border-forest"
          >
            Open bench [↗]
          </Link>
        </Card>
      </div>
    </div>
  );
}
