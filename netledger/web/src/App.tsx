// The list of screens and their web addresses.
// MotionConfig makes every animation follow the Windows "reduce motion" setting.
import { MotionConfig } from "motion/react";
import { Navigate, Route, Routes } from "react-router";
import { AppShell } from "./components/AppShell";
import { IntelligencePage } from "./features/intelligence/IntelligencePage";
import { CommitsPage } from "./features/commits/CommitsPage";
import { BlocksPage } from "./features/ipam/BlocksPage";
import { LookupPage } from "./features/lookup/LookupPage";
import { ReconcilePage } from "./features/reconcile/ReconcilePage";

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppShell>
        <Routes>
          <Route path="/ipam/blocks" element={<BlocksPage />} />
          <Route path="/ipam/lookup" element={<LookupPage />} />
          <Route path="/ipam/intelligence" element={<IntelligencePage />} />
          <Route path="/ipam/reconcile" element={<ReconcilePage />} />
          <Route path="/ipam/commits" element={<CommitsPage />} />
          <Route path="*" element={<Navigate to="/ipam/blocks" replace />} />
        </Routes>
      </AppShell>
    </MotionConfig>
  );
}
