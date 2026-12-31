import type { Metadata } from "next";

import { Quotes } from "@/components/screens/quotes";

export const metadata: Metadata = { title: "Cotizaciones" };

export default async function Page({ searchParams }: { searchParams: Promise<{ solicitud?: string }> }) {
  const { solicitud } = await searchParams;
  const from = /^\d{1,9}$/.test(solicitud ?? "") ? Number(solicitud) : null;
  return <Quotes key={from} from={from} />;
}
