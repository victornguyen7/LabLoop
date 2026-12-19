import { getBenchmark, getNoise } from "@/lib/data";

import { CompareView } from "./CompareView";

export default async function ComparePage() {
  const [b, n] = await Promise.all([getBenchmark(), getNoise()]);
  return <CompareView b={b} n={n} />;
}
