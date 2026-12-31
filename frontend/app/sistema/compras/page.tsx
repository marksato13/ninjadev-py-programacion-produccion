import type { Metadata } from "next";

import { Purchases } from "@/components/screens/purchases";

export const metadata: Metadata = { title: "Compras" };

export default function Page() {
  return <Purchases />;
}
