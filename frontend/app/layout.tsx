import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import type { ReactNode } from "react";

import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const title = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-title" });

export const metadata: Metadata = {
  title: { default: "Programación de producción", template: "%s | Programación de producción" },
  description: "Programa de la semana, reparto del trabajo del día y avance.",
  robots: { index: false, follow: false },
  icons: { icon: "data:," },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${body.variable} ${title.variable}`}>
      <body>{children}</body>
    </html>
  );
}
