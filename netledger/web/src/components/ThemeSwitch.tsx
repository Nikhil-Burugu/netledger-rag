// Switches between following Windows, daylight and dark, and remembers the choice on this computer.
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./ThemeSwitch.module.css";

const CHOICES = [
  { value: "system", label: "Follow Windows", Icon: Monitor },
  { value: "light", label: "Daylight", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const;

type Choice = (typeof CHOICES)[number]["value"];
const KEY = "netledger-theme";

function readChoice(): Choice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

function applyChoice(choice: Choice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
}

// Called once at start-up, so the page opens in the right theme without a flash.
export function applySavedTheme() {
  applyChoice(readChoice());
}

export function ThemeSwitch() {
  const [choice, setChoice] = useState<Choice>(readChoice);

  useEffect(() => {
    applyChoice(choice);
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      // Storage is blocked: the choice still works until the page is closed.
    }
  }, [choice]);

  return (
    <div className={styles.switch} role="group" aria-label="Theme">
      {CHOICES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          className={styles.option}
          aria-pressed={choice === value}
          title={label}
          onClick={() => setChoice(value)}
        >
          <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}
