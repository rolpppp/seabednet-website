import type { Metadata } from "next";
import { Host_Grotesk, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// DS 5: one sans family for everything and a mono for file names and IDs. Both are downloaded at build time and
// served from the app origin; nothing is fetched from Google at runtime (C-Art. III.3).
const hostGrotesk = Host_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-host-grotesk",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: {
    default: "SeaBed Lens",
    template: "%s · SeaBed Lens",
  },
  description: "The public website for the undergraduate thesis SeaBed-Net: seabed image segmentation and detection.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hostGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:px-3 focus:py-2 focus:rounded-control text-small"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
