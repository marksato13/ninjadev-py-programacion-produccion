import type { Metadata } from "next";

import { Suppliers } from "@/components/screens/purchases";

export const metadata: Metadata = { title: "Proveedores" };

export default function Page() {
  return <Suppliers />;
}
