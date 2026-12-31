import type { Metadata } from "next";

import { PurchaseSheet } from "@/components/screens/purchases";

export const metadata: Metadata = { title: "Orden de compra" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PurchaseSheet id={Number((await params).id)} />;
}
