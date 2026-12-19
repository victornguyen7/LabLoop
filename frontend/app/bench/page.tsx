import { getCampaign } from "@/lib/data";

import { BenchView } from "./BenchView";

export default async function BenchPage() {
  const c = await getCampaign();
  return <BenchView c={c} />;
}
