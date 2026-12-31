import type { Metadata } from "next";

import { DispatchSheet } from "@/components/screens/shipping";

export const metadata: Metadata = { title: "Despacho" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DispatchSheet id={Number((await params).id)} />;
}
