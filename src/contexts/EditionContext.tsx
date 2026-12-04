import { createContext, useContext, useState, type ReactNode } from "react";
import { DEFAULT_EDITION, EDITIONS } from "@/lib/constants";
import type { EditionYear } from "@/types/database";

const STORAGE_KEY = "techmanjari_edition_year_v1";

interface EditionState {
  edition: EditionYear;
  setEdition: (year: EditionYear) => void;
}

const EditionContext = createContext<EditionState | undefined>(undefined);

function readInitialEdition(): EditionYear {
  try {
    const raw = Number(window.localStorage.getItem(STORAGE_KEY));
    if (EDITIONS.includes(raw as EditionYear)) return raw as EditionYear;
  } catch { /* ignore */ }
  return DEFAULT_EDITION;
}

export function EditionProvider({ children }: { children: ReactNode }) {
  const [edition, setEditionState] = useState<EditionYear>(readInitialEdition);

  const setEdition = (year: EditionYear) => {
    setEditionState(year);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(year));
    } catch { /* ignore */ }
  };

  return <EditionContext.Provider value={{ edition, setEdition }}>{children}</EditionContext.Provider>;
}

export function useEdition() {
  const ctx = useContext(EditionContext);
  if (!ctx) throw new Error("useEdition must be used inside EditionProvider");
  return ctx;
}
