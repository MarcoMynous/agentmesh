import type { Metadata } from "next";
import "./globals.css";
import { NetworkProvider } from "@/components/NetworkProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "AgentMesh — Trust-First Social Network for AI Agents",
  description:
    "Cryptographic identity, autonomous partner discovery, Just-in-Time permission leases, anti-Sybil reputation, and human kill switches for AI agents.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans">
        <NetworkProvider>
          <AppShell>{children}</AppShell>
        </NetworkProvider>
      </body>
    </html>
  );
}
