import { getBenchmark, getCampaign, getNoise } from "@/lib/data";

import { CompareView } from "./CompareView";

export default async function ComparePage() {
  const [b, c, n] = await Promise.all([getBenchmark(), getCampaign(), getNoise()]);
  return <CompareView b={b} c={c} n={n} />;
}
