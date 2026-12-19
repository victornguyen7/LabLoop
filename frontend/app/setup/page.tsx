import { getCampaign } from "@/lib/data";

import { SetupForm } from "./SetupForm";

export default async function SetupPage() {
  const campaign = await getCampaign();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Define run</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          Name the variables and their ranges, choose where results come from, and set the batch.
          Everything here describes the condition space — which conditions exist is fair game;
          their outcomes stay sealed.
        </p>
      </div>
      <SetupForm campaign={campaign} />
    </div>
  );
}
