import type { Config } from "tailwindcss";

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
        background: "#f4f0e6",
        surface: "#fffdf7",
        "surface-elevated": "#ffffff",
        paper: "#fbf7ee",
        border: "#24211c",
        "border-muted": "#d8d0c2",
        civic: "#b74379",
        accent: {
          green: "#157a3f",
          yellow: "#8a6700",
          orange: "#b6531c",
          red: "#c9342b",
          blue: "#2f5f9c",
          cyan: "#007985",
          civic: "#b74379",
        },
        text: {
          primary: "#17140f",
          secondary: "#464139",
          muted: "#766d60",
        },
      },
      boxShadow: {
        ledger: "2px 2px 0 #24211c",
        "ledger-soft": "0 1px 0 rgba(36, 33, 28, 0.08)",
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
