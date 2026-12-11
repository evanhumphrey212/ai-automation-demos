import "./globals.css";
import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SiteNav } from "@/components/site-nav";
import { cn } from "@/lib/utils";

const sans = Public_Sans({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "AI office automation demos",
  description: "Two AI automations you can try: lead intake and inbox triage. Built in code and in n8n, scored on labeled test sets.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", sans.variable)}>
      <body className="min-h-dvh">
        <TooltipProvider>
          <SiteNav />
          <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">{children}</main>
          <footer className="mx-auto max-w-6xl px-4 pb-10 text-[13px] text-muted-foreground sm:px-6">
            Demo Co and every lead, email and invoice here are fictional. Anything you type is kept for your browser session only and deleted nightly. No email is ever sent.
          </footer>
        </TooltipProvider>
      </body>
    </html>
  );
}
