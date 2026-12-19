import type { Metadata } from "next";
import { Fira_Code, Inter } from "next/font/google";

import { ModelStatus } from "@/components/ModelStatus";
import { Nav } from "@/components/ui/Nav";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

const mono = Fira_Code({
  variable: "--font-mono-code",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "LabLoop — decide which experiments to run next",
  description:
    "A decision layer that proposes the next batch of experiments, so a lab finds good conditions in tens of experiments instead of thousands.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${mono.variable} antialiased`}>
        <a
          href="#main"
          className="label sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-forest focus:px-3 focus:py-2 focus:text-sage-2"
        >
          Skip to content
        </a>

        <div className="mx-auto min-h-screen max-w-[1500px] px-4 py-5 sm:px-6">
          <div className="rounded-2xl border border-dashed border-line bg-paper-2/60 px-4 py-4 sm:px-6">
            <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
              <div className="flex items-baseline gap-3">
                <span className="label text-ink">LabLoop</span>
                <span className="label label-muted hidden sm:inline">
                  Decision layer for condition screening
                </span>
              </div>
              <Nav />
            </header>

            <main id="main" className="py-6">
              <ModelStatus />
              {children}
            </main>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <span className="label label-muted">
                Runs in your browser · nothing you type is uploaded
              </span>
              <span className="label label-muted">T02 AI for Science</span>
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
}
