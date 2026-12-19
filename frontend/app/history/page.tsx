import { Suspense } from "react";

import { HistoryView } from "./HistoryView";

export default function HistoryPage() {
  return (
    <Suspense fallback={null}>
      <HistoryView />
    </Suspense>
  );
}
