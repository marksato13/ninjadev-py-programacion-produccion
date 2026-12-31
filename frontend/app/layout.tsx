import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import type { ReactNode } from "react";

import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const title = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-title" });

export const metadata: Metadata = {
  title: { default: "Nortevía", template: "%s | Nortevía" },
  description: "Señalización vial, industrial y de seguridad. Empresa ficticia: sitio de demostración.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${body.variable} ${title.variable}`}>
      <body>{children}</body>
    </html>
  );
}
