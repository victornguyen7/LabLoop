import { getCampaign } from "@/lib/data";

import { ReplayView } from "./ReplayView";

export default async function ReplayPage() {
  const c = await getCampaign();
  return <ReplayView c={c} />;
}
