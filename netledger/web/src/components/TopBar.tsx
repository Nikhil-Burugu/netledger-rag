// The bar across the top: where you are, and the search box (Ctrl+K).
import { Search } from "lucide-react";
import { useLocation } from "react-router";
import styles from "./TopBar.module.css";

const PAGE_NAMES: Record<string, [string, string]> = {
  "/ipam/blocks": ["IPAM", "Blocks"],
  "/ipam/lookup": ["IPAM", "Lookup"],
  "/ipam/intelligence": ["IPAM", "Intelligence"],
  "/ipam/reconcile": ["IPAM", "Reconcile"],
  "/ipam/commits": ["IPAM", "Commits"],
};

export function TopBar({ onSearch }: { onSearch: () => void }) {
  const { pathname } = useLocation();
  const [area, page] = PAGE_NAMES[pathname] ?? ["NetLedger", ""];

  return (
    <header className={styles.bar}>
      <p className={styles.where}>
        <span className="label">{area}</span>
        {page && (
          <>
            <span className={styles.slash} aria-hidden="true">/</span>
            <span className={`label ${styles.current}`}>{page}</span>
          </>
        )}
      </p>
      <button type="button" className={styles.search} onClick={onSearch}>
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        <span className={styles.searchText}>Search an IP, CIDR, site or name</span>
        <kbd className={styles.kbd}>Ctrl K</kbd>
      </button>
    </header>
  );
}
