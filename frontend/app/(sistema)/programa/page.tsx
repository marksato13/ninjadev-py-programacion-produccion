import type { Metadata } from "next";

import { Week } from "@/components/screens/week";

export const metadata: Metadata = { title: "Programa de la semana" };

export default async function Page({ searchParams }: { searchParams: Promise<{ pedido?: string }> }) {
  const { pedido } = await searchParams;
  return <Week key={pedido} initialOrder={typeof pedido === "string" ? pedido : ""} />;
}
