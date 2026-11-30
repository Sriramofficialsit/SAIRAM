import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { IconSprite } from "@/components/IconSprite";
import { AmbientBg } from "@/components/AmbientBg";
import { DevHealthBanner } from "@/components/DevHealthBanner";

// Fonts are served from the repo (app/fonts/, OFL-licensed, see LICENSE.txt), not
// fetched from Google at build time: next/font/google under Turbopack fails on some
// machines ("Can't resolve '@vercel/turbopack-next/internal/font/google/font'").
// Both files are variable fonts, so every weight in the range is available.
const grotesk = localFont({
  src: "./fonts/space-grotesk-variable-latin.woff2",
  weight: "300 700",
  variable: "--font-grotesk",
  display: "swap",
});
const rubik = localFont({
  src: "./fonts/rubik-variable-latin.woff2",
  weight: "300 900",
  variable: "--font-rubik",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CyberThulir — learn cybersecurity by doing",
  description:
    "A gamified cybersecurity training platform: interactive lessons, hands-on labs, a CTF arena, Red vs Blue, live sessions and 7 industry certifications.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grotesk.variable} ${rubik.variable}`}>
      <body>
        <AmbientBg />
        <IconSprite />
        {children}
        <DevHealthBanner />
      </body>
    </html>
  );
}
