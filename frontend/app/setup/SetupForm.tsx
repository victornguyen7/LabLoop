import { Card } from "@/components/ui/Card";
import { titleCase } from "@/lib/format";
import type { CampaignData } from "@/lib/types";

/* The run as it was actually defined, read from the campaign the loop ran.
 *
 * This was an editable form, but nothing it collected reached the backend: the
 * oracle radio, direction toggle, batch and separation sliders and the objective
 * dropdown all fed a <pre> block echoing their own state, and the loop only
 * maximises. A read-only panel says the same thing without implying otherwise.
 *
 * Z-prime now exists as an objective (`labloop-benchmark --objective zprime`), but
 * it is not switchable from here: the published tables carry no control replicates,
 * so a Z-prime run uses a different oracle rather than the same campaign with a
 * dropdown changed. Showing it as a dropdown option would imply otherwise. */

const BATCH_SIZE = 8;
const MIN_SEP = 0.12;

export function SetupForm({ campaign }: { campaign: CampaignData }) {
  const nSeed = 2 * campaign.variables.length;
  const rounds = Math.ceil(80 / BATCH_SIZE);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-4">
        <Card title="Run" aside={campaign.dataset}>
          <dl className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {[
              ["Title", campaign.title],
              ["Objective", `${campaign.objective} (${campaign.unit}), maximised`],
              ["Oracle", "Dataset replay — published experiments, one at a time"],
              ["Policy", `${campaign.policy} — EI + diversity filter`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="label label-muted">{k}</dt>
                <dd className="mt-0.5 text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title="Variables" aside={`${campaign.variables.length} defined`}>
          <ul className="space-y-2">
            {campaign.variables.map((v) => (
              <li key={v.name} className="rounded-lg bg-paper-2 p-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="label">{titleCase(v.name)}</span>
                  <span className="label label-muted">
                    {v.kind} · {v.levels.length} levels
                  </span>
                </div>
                <p className="mt-1 truncate font-mono text-[11px] text-ink-2">
                  {v.levels.join(", ")}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <aside className="space-y-4">
        <Card title="Design summary" tone="sage">
          <dl className="space-y-2.5">
            {[
              ["Condition pool", campaign.poolSize.toLocaleString()],
              ["Variables", String(campaign.variables.length)],
              ["Seed points before fitting", String(nSeed)],
              ["Batch size", String(BATCH_SIZE)],
              ["Rounds to 80 experiments", String(rounds)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-2">
                <dt className="label">{k}</dt>
                <dd className="font-mono text-sm tnum">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="label label-muted mt-4 border-t border-line pt-3 normal-case tracking-normal">
            A full factorial screen of this pool is {campaign.poolSize.toLocaleString()}{" "}
            experiments. The loop aims to reach a good condition in tens.
          </p>
        </Card>

        <Card title="Config">
          <pre className="overflow-x-auto rounded-md bg-paper-2 p-3 font-mono text-[10.5px] leading-relaxed">
{`Campaign(
  space,
  oracle=dataset,
  objective="${campaign.objective}",
  batch_size=${BATCH_SIZE},
  policy="${campaign.policy}",
  min_sep=${MIN_SEP},
  n_seed=${nSeed},
)`}
          </pre>
        </Card>
      </aside>
    </div>
  );
}
