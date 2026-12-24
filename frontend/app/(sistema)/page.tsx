import type { Metadata } from "next";

import { Home } from "@/components/screens/home";

export const metadata: Metadata = { title: "Inicio" };

export default function Page() {
  return <Home />;
}
