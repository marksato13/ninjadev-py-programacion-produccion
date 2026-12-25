import type { Metadata } from "next";

import { OrderForm } from "@/components/screens/order-form";

export const metadata: Metadata = { title: "Registro de pedido" };

export default function Page() {
  return <OrderForm />;
}
