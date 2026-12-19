import { OverviewView } from "./OverviewView";
import { getBenchmark } from "@/lib/data";

export default async function OverviewPage() {
  // The benchmark is a static artefact of `labloop-benchmark`, not live state: it is
  // a 20-seed sweep over sealed published data and does not change between visits.
  const benchmark = await getBenchmark();
  return <OverviewView benchmark={benchmark} />;
}
