import React, { Suspense } from "react";
import { DocsPortal } from "@/components/docs/DocsPortal";

export default function DocsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Loading documentation…
        </div>
      }
    >
      <DocsPortal />
    </Suspense>
  );
}
