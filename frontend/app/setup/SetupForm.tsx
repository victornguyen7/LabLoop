"use client";

import { useMemo, useState } from "react";

import { Card } from "@/components/ui/Card";
import { titleCase } from "@/lib/format";
import type { CampaignData } from "@/lib/types";

type VarRow = {
  id: string;
  name: string;
  kind: "categorical" | "continuous";
  levels: string;
  low: string;
  high: string;
  unit: string;
};

const ORACLES = [
  { id: "manual", label: "Manual entry", note: "a scientist types or pastes plate results" },
  { id: "dataset", label: "Dataset replay", note: "published experiments, revealed one at a time" },
  { id: "simulator", label: "Simulator", note: "hidden response surface with a known optimum" },
];

export function SetupForm({ campaign }: { campaign: CampaignData }) {
  const [name, setName] = useState("Buchwald–Hartwig condition screen");
  const [oracle, setOracle] = useState("dataset");
  const [objective, setObjective] = useState("yield");
  const [direction, setDirection] = useState("maximise");
  const [batch, setBatch] = useState(8);
  const [minSep, setMinSep] = useState(0.12);
  const [vars, setVars] = useState<VarRow[]>(() =>
    campaign.variables.map((v, i) => ({
      id: `v${i}`,
      name: v.name,
      kind: v.kind,
      levels: v.levels.join(", "),
      low: "",
      high: "",
      unit: v.unit,
    })),
  );

  // Two points per variable before anything is fitted -- the same rule the
  // Python Campaign uses, surfaced here so the budget is visible up front.
  const nSeed = 2 * vars.length;
  const poolSize = useMemo(
    () =>
      vars.reduce((acc, v) => {
        if (v.kind !== "categorical") return acc;
        const n = v.levels.split(",").filter((s) => s.trim()).length;
        return acc * Math.max(n, 1);
      }, 1),
    [vars],
  );

  function update(id: string, patch: Partial<VarRow>) {
    setVars((vs) => vs.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  }

  function addVar() {
    setVars((vs) => [
      ...vs,
      { id: `v${Date.now()}`, name: "", kind: "categorical", levels: "", low: "", high: "", unit: "" },
    ]);
  }

  const field =
    "w-full rounded-md border border-line bg-paper-2 px-2.5 py-1.5 text-sm focus:border-forest focus:bg-paper";

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <Card title="Run">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="run-name" className="label mb-1.5 block">
                Run name
              </label>
              <input
                id="run-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="objective" className="label mb-1.5 block">
                Objective
              </label>
              <select
                id="objective"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className={`${field} cursor-pointer`}
              >
                <option value="yield">Yield (%)</option>
                <option value="z_prime">Z′ factor</option>
                <option value="signal_to_background">Signal to background</option>
              </select>
              <p className="label label-muted mt-1.5">
                Z′ targets an assay fit for use, not just a big number.
              </p>
            </div>
          </div>
        </Card>

        <Card title="Oracle" aside="where results come from">
          <fieldset>
            <legend className="sr-only">Oracle</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ORACLES.map((o) => (
                <label
                  key={o.id}
                  className={`cursor-pointer rounded-lg border p-3 transition-colors duration-200 ${
                    oracle === o.id
                      ? "border-forest bg-sage-2"
                      : "border-dashed border-line hover:bg-paper-2"
                  }`}
                >
                  <input
                    type="radio"
                    name="oracle"
                    value={o.id}
                    checked={oracle === o.id}
                    onChange={() => setOracle(o.id)}
                    className="sr-only"
                  />
                  <span className="label block">{o.label}</span>
                  <span className="label label-muted mt-1.5 block normal-case tracking-normal">
                    {o.note}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>

        <Card title="Variables" aside={`${vars.length} defined`}>
          <div className="space-y-2">
            {vars.map((v) => (
              <div
                key={v.id}
                className="grid items-end gap-2 rounded-lg bg-paper-2 p-2.5 sm:grid-cols-[1.1fr_0.8fr_2fr_auto]"
              >
                <div>
                  <label htmlFor={`n-${v.id}`} className="label mb-1 block">
                    Name
                  </label>
                  <input
                    id={`n-${v.id}`}
                    value={v.name}
                    onChange={(e) => update(v.id, { name: e.target.value })}
                    className={field}
                  />
                </div>
                <div>
                  <label htmlFor={`k-${v.id}`} className="label mb-1 block">
                    Kind
                  </label>
                  <select
                    id={`k-${v.id}`}
                    value={v.kind}
                    onChange={(e) =>
                      update(v.id, { kind: e.target.value as VarRow["kind"] })
                    }
                    className={`${field} cursor-pointer`}
                  >
                    <option value="categorical">Categorical</option>
                    <option value="continuous">Continuous</option>
                  </select>
                </div>
                {v.kind === "categorical" ? (
                  <div>
                    <label htmlFor={`l-${v.id}`} className="label mb-1 block">
                      Levels (comma separated)
                    </label>
                    <input
                      id={`l-${v.id}`}
                      value={v.levels}
                      onChange={(e) => update(v.id, { levels: e.target.value })}
                      className={`${field} font-mono text-xs`}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor={`lo-${v.id}`} className="label mb-1 block">
                        Low
                      </label>
                      <input
                        id={`lo-${v.id}`}
                        value={v.low}
                        onChange={(e) => update(v.id, { low: e.target.value })}
                        className={field}
                      />
                    </div>
                    <div>
                      <label htmlFor={`hi-${v.id}`} className="label mb-1 block">
                        High
                      </label>
                      <input
                        id={`hi-${v.id}`}
                        value={v.high}
                        onChange={(e) => update(v.id, { high: e.target.value })}
                        className={field}
                      />
                    </div>
                    <div>
                      <label htmlFor={`u-${v.id}`} className="label mb-1 block">
                        Unit
                      </label>
                      <input
                        id={`u-${v.id}`}
                        value={v.unit}
                        onChange={(e) => update(v.id, { unit: e.target.value })}
                        className={field}
                      />
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setVars((vs) => vs.filter((x) => x.id !== v.id))}
                  aria-label={`Remove variable ${v.name || "untitled"}`}
                  className="label h-9 cursor-pointer rounded-md border border-line px-2.5 transition-colors duration-200 hover:bg-sage"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addVar}
            className="label mt-3 cursor-pointer rounded-md border border-dashed border-line px-3 py-2 transition-colors duration-200 hover:bg-sage"
          >
            [+] Add variable
          </button>
        </Card>

        <Card title="Batch">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="batch" className="label mb-1.5 block">
                Batch size — {batch} wells per round
              </label>
              <input
                id="batch"
                type="range"
                min={4}
                max={24}
                value={batch}
                onChange={(e) => setBatch(Number(e.target.value))}
                className="w-full cursor-pointer accent-[var(--color-forest)]"
              />
              <p className="label label-muted mt-1.5">
                A lab runs a plate column at once, not one well at a time.
              </p>
            </div>
            <div>
              <label htmlFor="minsep" className="label mb-1.5 block">
                Diversity filter — min separation {minSep.toFixed(2)}
              </label>
              <input
                id="minsep"
                type="range"
                min={0}
                max={0.5}
                step={0.01}
                value={minSep}
                onChange={(e) => setMinSep(Number(e.target.value))}
                className="w-full cursor-pointer accent-[var(--color-forest)]"
              />
              <p className="label label-muted mt-1.5">
                Stops the batch collapsing onto near-identical conditions.
              </p>
            </div>
          </div>
          <fieldset className="mt-4 border-t border-line-2 pt-3">
            <legend className="label mb-2">Direction</legend>
            <div className="flex gap-2">
              {["maximise", "minimise"].map((d) => (
                <label
                  key={d}
                  className={`label cursor-pointer rounded-md px-3 py-2 transition-colors duration-200 ${
                    direction === d ? "bg-forest text-sage-2" : "bg-paper-2 hover:bg-sage"
                  }`}
                >
                  <input
                    type="radio"
                    name="direction"
                    checked={direction === d}
                    onChange={() => setDirection(d)}
                    className="sr-only"
                  />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
      </div>

      <aside className="space-y-4">
        <Card title="Design summary" tone="sage">
          <dl className="space-y-2.5">
            {[
              ["Condition pool", poolSize.toLocaleString()],
              ["Variables", String(vars.length)],
              ["Seed points before fitting", String(nSeed)],
              ["Batch size", String(batch)],
              ["Rounds to 80 experiments", String(Math.ceil(80 / Math.max(batch, 1)))],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-2">
                <dt className="label">{k}</dt>
                <dd className="font-mono text-sm tnum">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="label label-muted mt-4 border-t border-line pt-3 normal-case tracking-normal">
            A full factorial screen of this pool is {poolSize.toLocaleString()} experiments. The
            loop aims to reach a good condition in tens.
          </p>
        </Card>

        <Card title="Generated config">
          <pre className="overflow-x-auto rounded-md bg-paper-2 p-3 font-mono text-[10.5px] leading-relaxed">
{`Campaign(
  space,
  oracle=${oracle},
  objective="${objective}",
  batch_size=${batch},
  policy="labloop",
  min_sep=${minSep.toFixed(2)},
  n_seed=${nSeed},
)`}
          </pre>
          <p className="label label-muted mt-2.5 normal-case tracking-normal">
            Variables: {vars.map((v) => titleCase(v.name)).filter(Boolean).join(", ") || "none"}
          </p>
        </Card>
      </aside>
    </div>
  );
}
