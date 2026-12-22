import type { Metadata } from "next";
import localFont from "next/font/local";
import { SIDE_PANEL_COLLAPSED_CLASS, SIDE_PANEL_COLLAPSED_KEY } from "@/lib/side-panel";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { TOP_BARS_COLLAPSED_CLASS, TOP_BARS_COLLAPSED_KEY } from "@/lib/top-bars";
import "./globals.css";

// Kept in the repository so the daily deploy never waits on a font service. Licence: src/fonts/OFL.txt.
const instrument = localFont({
  src: "../fonts/instrument-sans.woff2",
  weight: "400 700",
  variable: "--font-instrument",
});

// Runs before first paint so the stored theme and side-panel state never flash.
const preferencesInitScript = `
(function () {
  var root = document.documentElement;
  try {
    var storedTheme = window.localStorage.getItem("theme");
    if (storedTheme !== "dark") {
      root.classList.add("light");
      root.style.colorScheme = "light";
    } else {
      root.classList.remove("light");
      root.style.colorScheme = "dark";
    }

    var panelCollapsed = window.localStorage.getItem("${SIDE_PANEL_COLLAPSED_KEY}");
    // Collapsed by default; only an explicit "false" (the visitor opened it) keeps it open.
    root.classList.toggle("${SIDE_PANEL_COLLAPSED_CLASS}", panelCollapsed !== "false");
    if (panelCollapsed && panelCollapsed !== "true" && panelCollapsed !== "false") {
      window.localStorage.removeItem("${SIDE_PANEL_COLLAPSED_KEY}");
    }

    root.classList.toggle("${TOP_BARS_COLLAPSED_CLASS}", window.localStorage.getItem("${TOP_BARS_COLLAPSED_KEY}") === "true");
  } catch (_) {
    root.classList.remove("${TOP_BARS_COLLAPSED_CLASS}");
    root.classList.add("light", "${SIDE_PANEL_COLLAPSED_CLASS}");
    root.style.colorScheme = "light";
  }
})();
`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: "/",
    siteName: SITE_NAME,
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={instrument.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesInitScript }} />
      </head>
      <body className="bg-background font-sans text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
