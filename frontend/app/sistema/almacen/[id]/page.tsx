import type { Metadata } from "next";

import { StockItem } from "@/components/screens/stock";

export const metadata: Metadata = { title: "Material" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StockItem id={Number((await params).id)} />;
}
