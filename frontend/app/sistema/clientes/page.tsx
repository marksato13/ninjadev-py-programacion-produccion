import type { Metadata } from "next";

import { Customers } from "@/components/screens/customers";

export const metadata: Metadata = { title: "Clientes" };

export default function Page() {
  return <Customers />;
}
