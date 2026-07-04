import type { Metadata } from "next";
import { IBM_Plex_Mono, Outfit } from "next/font/google";
import "./globals.css";

const themeInitScript = `
(function () {
  try {
    var storedTheme = window.localStorage.getItem("theme");
    var root = document.documentElement;
    if (storedTheme === "light") {
      root.classList.add("light");
      root.style.colorScheme = "light";
      return;
    }
    root.classList.remove("light");
    root.style.colorScheme = "dark";
    if (storedTheme && storedTheme !== "dark") {
      window.localStorage.removeItem("theme");
    }
  } catch (_) {
    document.documentElement.classList.remove("light");
    document.documentElement.style.colorScheme = "dark";
  }
})();
`;

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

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
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${outfit.variable} ${plexMono.variable} bg-background font-sans text-text-primary antialiased`}>
        {children}
      </body>
    </html>
  );
}
