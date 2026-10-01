import type { Metadata } from "next";
import { SIDE_PANEL_COLLAPSED_CLASS, SIDE_PANEL_COLLAPSED_KEY } from "@/lib/side-panel";
import "./globals.css";

// Runs before first paint so the stored theme and side-panel state never flash.
const preferencesInitScript = `
(function () {
  var root = document.documentElement;
  try {
    var storedTheme = window.localStorage.getItem("theme");
    if (storedTheme === "light") {
      root.classList.add("light");
      root.style.colorScheme = "light";
    } else {
      root.classList.remove("light");
      root.style.colorScheme = "dark";
      if (storedTheme && storedTheme !== "dark") window.localStorage.removeItem("theme");
    }

    var panelCollapsed = window.localStorage.getItem("${SIDE_PANEL_COLLAPSED_KEY}");
    root.classList.toggle("${SIDE_PANEL_COLLAPSED_CLASS}", panelCollapsed === "true");
    if (panelCollapsed && panelCollapsed !== "true" && panelCollapsed !== "false") {
      window.localStorage.removeItem("${SIDE_PANEL_COLLAPSED_KEY}");
    }
  } catch (_) {
    root.classList.remove("light", "${SIDE_PANEL_COLLAPSED_CLASS}");
    root.style.colorScheme = "dark";
  }
})();
`;

export const metadata: Metadata = {
  title: "Mumbai Roads Monitor",
  description: "Track BMC road projects across Mumbai: which contractor is responsible, what BMC lists as In Progress, and which roads are past their expected end dates — from BMC's own public data.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesInitScript }} />
      </head>
      <body className="bg-background font-sans text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
