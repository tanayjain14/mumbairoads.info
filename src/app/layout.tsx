import type { Metadata } from "next";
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
      <body className="bg-background font-sans text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
