import { Suspense } from "react";

import { BenchView } from "./BenchView";

/* useSearchParams needs a Suspense boundary: the run id comes from ?run=. */
export default function BenchPage() {
  return (
    <Suspense fallback={null}>
      <BenchView />
    </Suspense>
  );
}
