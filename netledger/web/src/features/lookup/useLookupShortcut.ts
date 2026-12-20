// Opens and closes the lookup with Ctrl+K (Cmd+K on a Mac), from any screen.
import { useEffect, useState } from "react";

export function useLookupShortcut() {
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return { isOpen, open: () => setOpen(true), close: () => setOpen(false) };
}
