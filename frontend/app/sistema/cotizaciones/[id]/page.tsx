import type { Metadata } from "next";

import { QuoteSheet } from "@/components/screens/quotes";

export const metadata: Metadata = { title: "Cotización" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <QuoteSheet id={Number((await params).id)} />;
}
