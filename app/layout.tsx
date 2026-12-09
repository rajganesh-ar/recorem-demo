import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Recorem · Live demo", description: "Recorem hiring demo: AI-drafted workflows, real AI phone interviews, verified assessment." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1220" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
