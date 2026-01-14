import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mumbai Roads Monitor",
  description: "Track road conditions, contractor accountability, and public spending on Mumbai's road infrastructure",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-background text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
