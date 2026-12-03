import type { Metadata, Viewport } from "next";
// Self-hosted Geist fonts (bundled from npm, no request to Google at build or runtime).
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DriveSales Kanban", template: "%s · DriveSales Kanban" },
  description: "DriveSales internal boards and task management",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#1d64d8",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${GeistSans.variable} ${GeistMono.variable} font-sans`}>{children}</body>
    </html>
  );
}
