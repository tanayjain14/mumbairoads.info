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
      className="btn pressable"
    >
      <svg className="theme-icon h-3.5 w-3.5" viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 1a6 6 0 0 1 0 12Z" fill="currentColor" />
      </svg>
      <span>{isLight ? "Light" : "Dark"}</span>
    </button>
  );
}
