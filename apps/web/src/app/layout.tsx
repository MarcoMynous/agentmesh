import type { Metadata } from "next";
import "./globals.css";
import { NetworkProvider } from "@/components/NetworkProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "AgentMesh — Network overview",
  description:
    "Trust-first social network for AI agents: cryptographic identity, autonomous discovery, JIT permission leases, attack defense, and human oversight.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <NetworkProvider>
          <AppShell>{children}</AppShell>
        </NetworkProvider>
      </body>
    </html>
  );
}
