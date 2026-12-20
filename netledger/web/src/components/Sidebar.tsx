// The sidebar: NetLedger's name, the list of screens, and the theme switch.
// Screens that are not built yet are shown greyed out with the phase they arrive in.
// It can be pinned open, or collapsed to a narrow rail of icons that opens over the page
// while you point at it (or tab into it).
import { FileSpreadsheet, GitCommitHorizontal, GitCompareArrows, MapPin, Network, PanelLeftClose, Pin, ScanSearch } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Workflow } from "lucide-react";
import { NavLink } from "react-router";
import styles from "./Sidebar.module.css";
import { ThemeSwitch } from "./ThemeSwitch";

type Item = { label: string; Icon: LucideIcon; to?: string; later?: string };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "IPAM",
    items: [
      { label: "Blocks", Icon: Network, to: "/ipam/blocks" },
      { label: "Lookup", Icon: ScanSearch, to: "/ipam/lookup" },
      { label: "Intelligence", Icon: Workflow, to: "/ipam/intelligence" },
      { label: "Reconcile", Icon: GitCompareArrows, to: "/ipam/reconcile" },
      { label: "Sites", Icon: MapPin, later: "Phase 1" },
      { label: "Onboarding", Icon: FileSpreadsheet, later: "Phase 1" },
      { label: "Commits", Icon: GitCommitHorizontal, to: "/ipam/commits" },
    ],
  },
];

type Props = { pinned: boolean; onTogglePin: () => void };

export function Sidebar({ pinned, onTogglePin }: Props) {
  return (
    <aside className={`${styles.sidebar} ${pinned ? "" : styles.rail}`}>
      <div className={styles.top}>
        <NavLink to="/ipam/blocks" className={styles.brand}>
          <svg className={styles.mark} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <rect x="1" y="7" width="8" height="6" rx="1" fill="currentColor" />
            <rect x="10.5" y="7" width="4" height="6" rx="1" className={styles.markMine} />
            <rect x="16" y="7.5" width="3" height="5" rx="1" fill="none" stroke="currentColor" opacity="0.5" />
          </svg>
          <span className={`${styles.brandName} ${styles.fade}`}>
            Net<em className={styles.serif}>Ledger</em>
          </span>
        </NavLink>
        <button
          type="button"
          className={`${styles.pin} ${styles.fade}`}
          onClick={onTogglePin}
          aria-pressed={pinned}
          aria-label={pinned ? "Collapse the sidebar" : "Pin the sidebar open"}
          title={pinned ? "Collapse the sidebar" : "Pin the sidebar open"}
        >
          {pinned ? <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden="true" /> : <Pin size={16} strokeWidth={1.75} aria-hidden="true" />}
        </button>
      </div>

      <nav className={styles.nav} aria-label="Screens">
        {GROUPS.map((group) => (
          <div key={group.title} className={styles.group}>
            <p className={`label ${styles.groupLabel} ${styles.fade}`}>{group.title}</p>
            {group.items.map(({ label, Icon, to, later }) =>
              to ? (
                <NavLink key={label} to={to} title={label} className={({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link)}>
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.fade}>{label}</span>
                </NavLink>
              ) : (
                <span key={label} className={styles.later} title={`${label} arrives in ${later}`}>
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.fade}>{label}</span>
                  <span className={`${styles.laterTag} ${styles.fade}`}>{later}</span>
                </span>
              ),
            )}
          </div>
        ))}
      </nav>

      <div className={`${styles.bottom} ${styles.fade}`}>
        <ThemeSwitch />
      </div>
    </aside>
  );
}

const PIN_KEY = "netledger-sidebar";

// Whether the sidebar is pinned open, as last left in this browser. Pinned unless you collapsed it.
export function savedPin(): boolean {
  try {
    return localStorage.getItem(PIN_KEY) !== "collapsed";
  } catch {
    return true;
  }
}

export function savePin(pinned: boolean) {
  try {
    localStorage.setItem(PIN_KEY, pinned ? "pinned" : "collapsed");
  } catch {
    // The browser does not keep it; the sidebar simply opens pinned next time
  }
}
