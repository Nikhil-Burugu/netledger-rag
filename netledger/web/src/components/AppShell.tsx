// The frame around every screen: the sidebar on the left (pinned open or collapsed to a rail),
// the top bar, the page, and the Ctrl+K lookup that can open from anywhere.
import { useEffect, useState, type ReactNode } from "react";
import { loadBlocks } from "../features/ipam/blocksStore";
import { LookupPalette } from "../features/lookup/LookupPalette";
import { useLookupShortcut } from "../features/lookup/useLookupShortcut";
import styles from "./AppShell.module.css";
import { savedPin, savePin, Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export function AppShell({ children }: { children: ReactNode }) {
  const lookup = useLookupShortcut();
  const [pinned, setPinned] = useState(savedPin);

  // Load the blocks once when NetLedger opens, so the lookup works from any screen.
  useEffect(() => {
    loadBlocks();
  }, []);

  function togglePin() {
    savePin(!pinned);
    setPinned(!pinned);
  }

  return (
    <div className={`${styles.shell} ${pinned ? "" : styles.collapsed}`}>
      <Sidebar pinned={pinned} onTogglePin={togglePin} />
      <div className={styles.main}>
        <TopBar onSearch={lookup.open} />
        <main className={styles.page}>{children}</main>
      </div>
      <LookupPalette isOpen={lookup.isOpen} onClose={lookup.close} />
    </div>
  );
}
