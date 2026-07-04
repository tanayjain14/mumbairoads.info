import type { Config } from "tailwindcss";

const token = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: token("--color-background"),
        surface: token("--color-surface"),
        "surface-elevated": token("--color-surface-elevated"),
        paper: token("--color-paper"),
        border: token("--color-border"),
        "border-muted": token("--color-border-muted"),
        civic: token("--color-civic"),
        accent: {
          green: token("--color-status-active"),
          yellow: token("--color-status-on-hold"),
          orange: token("--color-status-neglected"),
          red: token("--color-status-overdue"),
          blue: token("--color-accent-blue"),
          cyan: token("--color-status-completed"),
          civic: token("--color-civic"),
        },
        text: {
          primary: token("--color-text-primary"),
          secondary: token("--color-text-secondary"),
          muted: token("--color-text-muted"),
        },
      },
      boxShadow: {
        ledger: "var(--shadow-ledger)",
        "ledger-soft": "var(--shadow-ledger-soft)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      zIndex: {
        map: "1000",
        backdrop: "1190",
        sheet: "1200",
      },
    },
  },
  plugins: [],
};

export default config;
