import type { Metadata } from "next";

import { Start } from "@/components/screens/start";

export const metadata: Metadata = { title: "Inicio" };

export default function Page() {
  return <Start />;
}
