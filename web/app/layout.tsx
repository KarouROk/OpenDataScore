import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import "./globals.css";

// next/font downloads the fonts at build time and serves them from this site,
// so visitors never make a request to Google.
// Public Sans was designed for government websites, which suits a site about public bodies.
const sans = Public_Sans({ subsets: ["latin"], weight: ["400", "500", "700", "800"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "OpenDataScore CH",
  description:
    "A weekly check of the metadata on opendata.swiss: how fresh, reachable, openly licensed and complete the datasets are.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
