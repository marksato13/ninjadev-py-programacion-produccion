import type { Metadata } from "next";

import { Stock } from "@/components/screens/stock";

export const metadata: Metadata = { title: "Almacén" };

export default function Page() {
  return <Stock />;
}
