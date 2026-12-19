"use client";

import { useMemo, useState } from "react";

import { BenchPlan } from "@/components/BenchPlan";
import { Heatmap } from "@/components/Heatmap";
import { PlateMap, type Well } from "@/components/PlateMap";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { fmt } from "@/lib/format";
import type { CampaignData } from "@/lib/types";

export function BenchView({ c }: { c: CampaignData }) {
  const [roundNo, setRoundNo] = useState(c.rounds.length);
  const [layer, setLayer] = useState<"mu" | "sd">("mu");

  const round = c.rounds[roundNo - 1];
  const varNames = c.variables.map((v) => v.name);

  const observed = useMemo(
    () => c.rounds.slice(0, roundNo).flatMap((r) => r.picks.map((p) => p.index)),
    [c.rounds, roundNo],
  );

  const wells: Well[] = useMemo(
    () =>
      c.rounds.slice(0, roundNo).flatMap((r) =>
        r.picks.map((p) => ({
          well: p.well,
          measured: p.measured,
          predicted: p.predicted,
          label: Object.values(p.condition).join(" · "),
          round: r.number,
          current: r.number === roundNo,
        })),
      ),
    [c.rounds, roundNo],
  );

  const surface = round.surface;
  const values = surface ? (layer === "mu" ? surface.mu : surface.sd) : null;
  const sdMax = useMemo(() => {
    if (!surface) return 30;
    const flat = surface.sd.flat().filter((v): v is number => v !== null);
    return flat.length ? Math.max(...flat) : 30;
  }, [surface]);

  const measured = round.picks.map((p) => p.measured).filter((v): v is number => v !== null);
  const roundBest = measured.length ? Math.max(...measured) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Bench</h1>
          <p className="mt-2 text-sm text-ink-2">
            Round {round.number} · {round.reason} · plate 1, column {round.number}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="label label-muted">Round</span>
          {c.rounds.map((r) => (
            <button
              key={r.number}
              type="button"
              onClick={() => setRoundNo(r.number)}
              aria-current={r.number === roundNo ? "true" : undefined}
              className={`label h-8 w-8 cursor-pointer rounded-md transition-colors duration-200 ${
                r.number === roundNo
                  ? "bg-forest text-sage-2"
                  : "bg-paper-2 hover:bg-sage"
              }`}
            >
              {r.number}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        <Card title="Experiments used" aside="cumulative">
          <Stat size="md" value={round.experimentsUsed} caption={`of ${c.poolSize.toLocaleString()}`} />
        </Card>
        <Card title="Best this round" aside={`${round.picks.length} wells`}>
          <Stat size="md" value={fmt(roundBest)} unit="%" caption="measured" />
        </Card>
        <Card title="Best so far" aside="campaign">
          <Stat size="md" value={fmt(round.bestSoFar)} unit="%" caption={`optimum ${fmt(c.optimum, 0)}%`} />
        </Card>
        <Card title="Model state" aside={surface ? "fitted" : "seed"}>
          <Stat
            size="md"
            value={surface ? "GP" : "—"}
            caption={surface ? "refit on observed set" : "space-filling design"}
          />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Plate map" aside={`plate 1 · one column per round`}>
          <PlateMap wells={wells} />
        </Card>

        <Card
          title="Response surface"
          aside={
            <span className="flex gap-1.5">
              {(["mu", "sd"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLayer(k)}
                  className={`label cursor-pointer rounded px-2 py-1 transition-colors duration-200 ${
                    layer === k ? "bg-forest text-sage-2" : "bg-paper-2 hover:bg-sage"
                  }`}
                >
                  {k === "mu" ? "Predicted" : "Uncertainty"}
                </button>
              ))}
            </span>
          }
        >
          {values ? (
            <Heatmap
              slice={c.slice}
              values={values}
              picked={round.picks.map((p) => p.index)}
              observed={observed}
              min={0}
              max={layer === "mu" ? 100 : Math.ceil(sdMax)}
              unit={layer === "mu" ? "%" : ""}
              legendLabel={layer === "mu" ? "predicted yield" : "posterior sd"}
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-paper-2 text-center">
              <p className="label">No model yet</p>
              <p className="label label-muted max-w-xs normal-case tracking-normal">
                Round 1 is a space-filling seed design. With fewer than 2× the number of
                variables measured, there is nothing worth fitting.
              </p>
            </div>
          )}
        </Card>
      </div>

      <Card
        title={`Bench plan — round ${round.number}`}
        aside={new Date(round.timestamp).toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })}
      >
        <BenchPlan round={round} varNames={varNames} objective={c.objective} />
      </Card>
    </div>
  );
}
