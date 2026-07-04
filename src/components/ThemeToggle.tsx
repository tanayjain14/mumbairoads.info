"use client";

import { useEffect, useState } from "react";

type Theme = "dark" | "light";

function themeFromDom(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;

  try {
    window.localStorage.setItem("theme", theme);
  } catch {
    // The class change still applies if storage is unavailable.
  }
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(themeFromDom());
  }, []);

  const isLight = theme === "light";
  const nextTheme: Theme = isLight ? "dark" : "light";

  return (
    <button
      type="button"
      aria-label={`Switch to ${nextTheme} theme`}
      aria-pressed={isLight}
      onClick={() => {
        applyTheme(nextTheme);
        setTheme(nextTheme);
      }}
      className="pressable inline-flex min-h-11 min-w-11 items-center gap-2 border border-border bg-surface-elevated px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic"
    >
      <span className="h-2 w-2 bg-civic" aria-hidden="true" />
      <span>{isLight ? "Light" : "Dark"}</span>
    </button>
  );
}
